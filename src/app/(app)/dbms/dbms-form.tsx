"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntityLogo } from "@/components/entity-logo";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { OptionSelect } from "@/components/forms/option-select";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { ImageUpload } from "@/components/image-upload";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useOptions } from "@/hooks/use-options";
import { useSaveEntity } from "@/hooks/use-save-entity";
import { VendorOption, type VendorOptionData } from "@/components/vendor-option";

export interface Dbms extends RecordMeta {
  id: string;
  name: string;
  vendorId: string | null;
  vendor: { id: string; name: string; logoId: string | null } | null;
  logoId: string | null;
}

const FORM_ID = "dbms-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  dbms: Dbms | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function DbmsForm({ dbms, readOnly, onClose }: Props) {
  const t = useTranslations();
  const vendors = useOptions<VendorOptionData>("/vendors", "/options", dbms !== undefined);

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    // Opcional: vazio = sem fornecedor
    vendorId: z.string(),
    logoId: z.string().nullable(),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: dbms?.name ?? "",
      vendorId: dbms?.vendorId ?? "",
      logoId: dbms?.logoId ?? null,
      active: dbms?.active ?? true,
    },
    disabled: readOnly,
  });
  const name = useWatch({ control: form.control, name: "name" });

  const save = useSaveEntity<Values>({
    resource: "/dbms",
    entityId: dbms?.id,
    form,
    toBody: ({ vendorId, ...values }) => ({ ...values, vendorId: vendorId || null }),
    fieldErrors: { DBMS_NAME_TAKEN: "name", VENDOR_NOT_FOUND: "vendorId", VENDOR_INACTIVE: "vendorId" },
    onSaved: onClose,
  });

  const title = !dbms
    ? t("pages.dbms.new")
    : readOnly
      ? dbms.name
      : t("pages.dbms.edit");

  const text = (field: "name", label: string) => (
    <Controller
      control={form.control}
      name={field}
      render={({ field: input, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`dbms-${field}`}>{label}</FieldLabel>
          <Input id={`dbms-${field}`} {...input} aria-invalid={fieldState.invalid} autoFocus={field === "name" && !readOnly} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

  return (
    <EntitySheet
      open={dbms !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
    >
      <form id={FORM_ID} onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
        <FieldGroup>
          {text("name", t("pages.dbms.name"))}
          <Controller
            control={form.control}
            name="vendorId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="dbms-vendor">{t("pages.dbms.vendor")}</FieldLabel>
                <OptionSelect
                  id="dbms-vendor"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={vendors.data}
                  placeholder={t("pages.dbms.noVendor")}
                  emptyLabel={t("common.noneOption")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={dbms?.vendorId}
                  renderOption={(option) => <VendorOption vendor={option} />}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="logoId"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="dbms-logo">{t("common.logo")}</FieldLabel>
                <ImageUpload
                  id="dbms-logo"
                  value={field.value}
                  onChange={field.onChange}
                  disabled={readOnly}
                  placeholder={<EntityLogo name={name || "?"} logoId={null} className="size-full rounded-none border-0 text-lg" />}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="dbms-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {dbms && <RecordInfo record={dbms} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
