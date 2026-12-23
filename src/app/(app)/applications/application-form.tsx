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
import { Textarea } from "@/components/ui/textarea";
import { useSaveEntity } from "@/hooks/use-save-entity";

export interface Application extends RecordMeta {
  id: string;
  name: string;
  description: string | null;
}

const FORM_ID = "application-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  application: Application | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function ApplicationForm({ application, readOnly, onClose }: Props) {
  const t = useTranslations();

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    description: z.string().trim().max(500, t("validation.maxLength", { max: 500 })),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: application?.name ?? "",
      description: application?.description ?? "",
      active: application?.active ?? true,
    },
    disabled: readOnly,
  });

  const save = useSaveEntity({
    resource: "/applications",
    entityId: application?.id,
    form,
    fieldErrors: { APPLICATION_NAME_TAKEN: "name" },
    toBody: ({ description, ...values }) => ({ ...values, description: description || null }),
    onSaved: onClose,
  });

  const title = !application
    ? t("pages.applications.new")
    : readOnly
      ? application.name
      : t("pages.applications.edit");

  return (
    <EntitySheet
      open={application !== undefined}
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
                <FieldLabel htmlFor="application-name">{t("pages.applications.name")}</FieldLabel>
                <Input id="application-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="application-description">{t("common.description")}</FieldLabel>
                <Textarea id="application-description" rows={3} {...field} aria-invalid={fieldState.invalid} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="application-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {application && <RecordInfo record={application} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
