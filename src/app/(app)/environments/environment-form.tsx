"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EnvironmentBadge } from "@/components/environment-badge";
import { ColorField } from "@/components/forms/color-field";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSaveEntity } from "@/hooks/use-save-entity";

export interface Environment extends RecordMeta {
  id: string;
  name: string;
  color: string;
}

const FORM_ID = "environment-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  environment: Environment | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function EnvironmentForm({ environment, readOnly, onClose }: Props) {
  const t = useTranslations();

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, t("validation.color")),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: environment?.name ?? "",
      color: environment?.color ?? "#2563eb",
      active: environment?.active ?? true,
    },
    disabled: readOnly,
  });
  const [name, color] = useWatch({ control: form.control, name: ["name", "color"] });

  const save = useSaveEntity({
    resource: "/environments",
    entityId: environment?.id,
    form,
    fieldErrors: { ENVIRONMENT_NAME_TAKEN: "name" },
    onSaved: onClose,
  });

  const title = !environment
    ? t("pages.environments.new")
    : readOnly
      ? environment.name
      : t("pages.environments.edit");

  return (
    <EntitySheet
      open={environment !== undefined}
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
                <FieldLabel htmlFor="environment-name">{t("pages.environments.name")}</FieldLabel>
                <Input id="environment-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="color"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="environment-color">{t("pages.environments.color")}</FieldLabel>
                <ColorField
                  id="environment-color"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                />
                <FieldError errors={[fieldState.error]} />
                {/^#[0-9a-fA-F]{6}$/.test(color) && (
                  <FieldDescription className="flex items-center gap-2">
                    {t("pages.environments.preview")}:
                    <EnvironmentBadge environment={{ name: name || "—", color }} />
                  </FieldDescription>
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="environment-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {environment && <RecordInfo record={environment} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
