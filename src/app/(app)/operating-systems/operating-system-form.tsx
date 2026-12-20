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

export interface OperatingSystem extends RecordMeta {
  id: string;
  name: string;
  version: string;
  vendorId: string;
  vendor: { id: string; name: string; logoId: string | null };
  logoId: string | null;
}

const FORM_ID = "operating-system-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  operatingSystem: OperatingSystem | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function OperatingSystemForm({ operatingSystem: os, readOnly, onClose }: Props) {
  const t = useTranslations();
  const vendors = useOptions<VendorOptionData>("/vendors", "/options", os !== undefined);

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    version: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(50, t("validation.maxLength", { max: 50 })),
    vendorId: z.string().min(1, t("validation.required")),
    logoId: z.string().nullable(),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: os?.name ?? "",
      version: os?.version ?? "",
      vendorId: os?.vendorId ?? "",
      logoId: os?.logoId ?? null,
      active: os?.active ?? true,
    },
    disabled: readOnly,
  });
  const name = useWatch({ control: form.control, name: "name" });

  const save = useSaveEntity({
    resource: "/operating-systems",
    entityId: os?.id,
    form,
    fieldErrors: { OPERATING_SYSTEM_TAKEN: "version", VENDOR_NOT_FOUND: "vendorId", VENDOR_INACTIVE: "vendorId" },
    onSaved: onClose,
  });

  const title = !os
    ? t("pages.operatingSystems.new")
    : readOnly
      ? `${os.name} ${os.version}`
      : t("pages.operatingSystems.edit");

  const text = (field: "name" | "version", label: string) => (
    <Controller
      control={form.control}
      name={field}
      render={({ field: input, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`os-${field}`}>{label}</FieldLabel>
          <Input id={`os-${field}`} {...input} aria-invalid={fieldState.invalid} autoFocus={field === "name" && !readOnly} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

  return (
    <EntitySheet
      open={os !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
    >
      <form id={FORM_ID} onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
        <FieldGroup>
          {text("name", t("pages.operatingSystems.name"))}
          {text("version", t("pages.operatingSystems.version"))}
          <Controller
            control={form.control}
            name="vendorId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="os-vendor">{t("pages.operatingSystems.vendor")}</FieldLabel>
                <OptionSelect
                  id="os-vendor"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={vendors.data}
                  placeholder={t("pages.operatingSystems.selectVendor")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={os?.vendorId}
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
                <FieldLabel htmlFor="os-logo">{t("common.logo")}</FieldLabel>
                <ImageUpload
                  id="os-logo"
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
                id="os-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {os && <RecordInfo record={os} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
