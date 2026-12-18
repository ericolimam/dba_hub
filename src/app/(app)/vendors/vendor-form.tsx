"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntityLogo } from "@/components/entity-logo";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { ImageUpload } from "@/components/image-upload";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSaveEntity } from "@/hooks/use-save-entity";

export interface Vendor extends RecordMeta {
  id: string;
  name: string;
  logoId: string | null;
}

const FORM_ID = "vendor-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  vendor: Vendor | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function VendorForm({ vendor, readOnly, onClose }: Props) {
  const t = useTranslations();

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    logoId: z.string().nullable(),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: vendor?.name ?? "",
      logoId: vendor?.logoId ?? null,
      active: vendor?.active ?? true,
    },
    disabled: readOnly,
  });
  const name = useWatch({ control: form.control, name: "name" });

  const save = useSaveEntity({
    resource: "/vendors",
    entityId: vendor?.id,
    form,
    fieldErrors: { VENDOR_NAME_TAKEN: "name" },
    onSaved: onClose,
  });

  const title = !vendor ? t("pages.vendors.new") : readOnly ? vendor.name : t("pages.vendors.edit");

  return (
    <EntitySheet
      open={vendor !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
    >
      <form id={FORM_ID} onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
        <FieldGroup>
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="vendor-name">{t("pages.vendors.name")}</FieldLabel>
                <Input id="vendor-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="logoId"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="vendor-logo">{t("common.logo")}</FieldLabel>
                <ImageUpload
                  id="vendor-logo"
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
                id="vendor-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {vendor && <RecordInfo record={vendor} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
