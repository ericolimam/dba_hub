"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheckIcon } from "lucide-react";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSaveEntity } from "@/hooks/use-save-entity";
import { fullMatrix, grantedModules, type ModulePermission } from "@/lib/permissions";
import { PermissionMatrix } from "./permission-matrix";

export interface Profile extends RecordMeta {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: ModulePermission[];
  userCount: number;
}

const FORM_ID = "profile-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  profile: Profile | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function ProfileForm({ profile, readOnly, onClose }: Props) {
  const t = useTranslations();
  const isSystem = profile?.isSystem ?? false;

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    description: z.string().trim().max(500, t("validation.maxLength", { max: 500 })),
    permissions: z.array(z.custom<ModulePermission>()),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: profile?.name ?? "",
      description: profile?.description ?? "",
      permissions: fullMatrix(profile?.permissions),
      active: profile?.active ?? true,
    },
    disabled: readOnly,
  });

  const save = useSaveEntity<Values, Profile>({
    resource: "/profiles",
    entityId: profile?.id,
    form,
    // O perfil de sistema tem sempre acesso total: só o nome e a descrição podem mudar
    toBody: ({ permissions, active, description, ...values }) => ({
      ...values,
      description: description || null,
      ...(!isSystem && { permissions: grantedModules(permissions), active }),
    }),
    fieldErrors: { PROFILE_NAME_TAKEN: "name", PROFILE_SELF_LOCKOUT: "permissions" },
    onSaved: onClose,
  });

  const title = !profile ? t("pages.profiles.new") : readOnly ? profile.name : t("pages.profiles.edit");

  return (
    <EntitySheet
      open={profile !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
      size="wide"
    >
      <form id={FORM_ID} onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
        <FieldGroup>
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="profile-name">{t("common.name")}</FieldLabel>
                <Input id="profile-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="profile-description">{t("common.description")}</FieldLabel>
                <Textarea id="profile-description" rows={2} {...field} aria-invalid={fieldState.invalid} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          {isSystem ? (
            <p className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              {t("pages.profiles.systemHint")}
            </p>
          ) : (
            <Controller
              control={form.control}
              name="permissions"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>{t("pages.profiles.permissions")}</FieldLabel>
                  <PermissionMatrix value={field.value} onChange={field.onChange} disabled={readOnly} />
                  <FieldDescription>
                    {grantedModules(field.value).length === 0
                      ? t("pages.profiles.noPermissionsHint")
                      : t("pages.profiles.impliedViewHint")}
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          )}
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="profile-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly || isSystem}
              />
            )}
          />
          {profile && <RecordInfo record={profile} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
