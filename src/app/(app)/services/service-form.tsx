"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSaveEntity } from "@/hooks/use-save-entity";

export interface Service extends RecordMeta {
  id: string;
  name: string;
}

const FORM_ID = "service-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  service: Service | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function ServiceForm({ service, readOnly, onClose }: Props) {
  const t = useTranslations();

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: service?.name ?? "",
      active: service?.active ?? true,
    },
    disabled: readOnly,
  });

  const save = useSaveEntity({
    resource: "/services",
    entityId: service?.id,
    form,
    fieldErrors: { SERVICE_NAME_TAKEN: "name" },
    onSaved: onClose,
  });

  const title = !service
    ? t("pages.services.new")
    : readOnly
      ? service.name
      : t("pages.services.edit");

  return (
    <EntitySheet
      open={service !== undefined}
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
                <FieldLabel htmlFor="service-name">{t("pages.services.name")}</FieldLabel>
                <Input id="service-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="service-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {service && <RecordInfo record={service} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
