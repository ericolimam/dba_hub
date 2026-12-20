"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { OptionSelect } from "@/components/forms/option-select";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { ImageUpload } from "@/components/image-upload";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useOptions } from "@/hooks/use-options";
import { useSaveEntity } from "@/hooks/use-save-entity";
import { api } from "@/lib/api-client";
import { initials } from "@/lib/session-user";

export interface User extends RecordMeta {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  photoId: string | null;
  profileId: string;
  profile: { id: string; name: string; isSystem: boolean };
  lastLoginAt: string | null;
}

const FORM_ID = "user-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  user: User | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function UserForm({ user, readOnly, onClose }: Props) {
  const t = useTranslations();
  const isEdit = Boolean(user);
  const profiles = useOptions("/profiles", "/options", user !== undefined);

  const password = z.string().min(8, t("validation.minLength", { min: 8 })).max(128);
  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(150, t("validation.maxLength", { max: 150 })),
    email: z.email(t("validation.email")).max(254),
    phone: z.string().trim().max(30, t("validation.maxLength", { max: 30 })),
    photoId: z.string().nullable(),
    profileId: z.string().min(1, t("validation.required")),
    // Obrigatória ao criar; ao editar, vazia mantém a atual
    password: isEdit ? z.union([z.literal(""), password]) : password,
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
      photoId: user?.photoId ?? null,
      profileId: user?.profileId ?? "",
      password: "",
      active: user?.active ?? true,
    },
    disabled: readOnly,
  });
  const name = useWatch({ control: form.control, name: "name" });

  const save = useSaveEntity<Values, User>({
    resource: "/users",
    entityId: user?.id,
    form,
    toBody: ({ password: pwd, phone, ...values }) => ({ ...values, phone: phone || null, ...(!isEdit && { password: pwd }) }),
    // Ao editar, a nova password é definida num pedido próprio
    afterSave: async (saved, values) => {
      if (isEdit && values.password) await api.post(`/users/${saved.id}/password`, { password: values.password });
    },
    fieldErrors: {
      USER_EMAIL_TAKEN: "email",
      PROFILE_NOT_FOUND: "profileId",
      PROFILE_INACTIVE: "profileId",
      USER_SELF_LOCKOUT: "active",
      LAST_ADMIN: "active",
    },
    onSaved: onClose,
  });

  const title = !user ? t("pages.users.new") : readOnly ? user.name : t("pages.users.edit");

  const text = (field: "name" | "email" | "phone", label: string, type = "text", autoComplete = "off") => (
    <Controller
      control={form.control}
      name={field}
      render={({ field: input, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`user-${field}`}>{label}</FieldLabel>
          <Input
            id={`user-${field}`}
            type={type}
            autoComplete={autoComplete}
            {...input}
            aria-invalid={fieldState.invalid}
            autoFocus={field === "name" && !readOnly}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

  return (
    <EntitySheet
      open={user !== undefined}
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
            name="photoId"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="user-photo">{t("pages.users.photo")}</FieldLabel>
                <ImageUpload
                  id="user-photo"
                  value={field.value}
                  onChange={field.onChange}
                  disabled={readOnly}
                  shape="round"
                  placeholder={<span className="text-lg font-semibold text-muted-foreground">{initials(name || "?")}</span>}
                />
              </Field>
            )}
          />
          {text("name", t("pages.users.name"))}
          {text("email", t("pages.users.email"), "email")}
          {text("phone", t("pages.users.phone"), "tel")}
          <Controller
            control={form.control}
            name="profileId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="user-profile">{t("pages.users.profile")}</FieldLabel>
                <OptionSelect
                  id="user-profile"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={profiles.data}
                  placeholder={t("pages.users.selectProfile")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={user?.profileId}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          {!readOnly && (
            <Controller
              control={form.control}
              name="password"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="user-password">
                    {isEdit ? t("pages.users.newPassword") : t("pages.users.password")}
                  </FieldLabel>
                  <Input
                    id="user-password"
                    type="password"
                    autoComplete="new-password"
                    {...field}
                    aria-invalid={fieldState.invalid}
                  />
                  {isEdit && <FieldDescription>{t("pages.users.passwordHint")}</FieldDescription>}
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          )}
          <Controller
            control={form.control}
            name="active"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <SwitchField
                  id="user-active"
                  label={t("common.active")}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={readOnly}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          {user && <RecordInfo record={user} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
