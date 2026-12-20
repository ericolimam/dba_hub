"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
import type { User } from "@/app/(app)/admin/users/user-form";
import { RecordInfo } from "@/components/forms/record-info";
import { ImageUpload } from "@/components/image-upload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useErrorMessage } from "@/hooks/use-error-message";
import { ApiError, api } from "@/lib/api-client";
import { initials } from "@/lib/session-user";

const ACCOUNT_KEY = ["/account"];

export function MyProfile() {
  const errorMessage = useErrorMessage();
  const account = useQuery({ queryKey: ACCOUNT_KEY, queryFn: () => api.get<User>("/account") });

  if (account.isPending) return <Skeleton className="h-80 w-full" />;
  if (account.isError) return <p className="text-sm text-destructive">{errorMessage(account.error)}</p>;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Details user={account.data} />
      <ChangePassword />
    </div>
  );
}

function Details({ user }: { user: User }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(150, t("validation.maxLength", { max: 150 })),
    phone: z.string().trim().max(30, t("validation.maxLength", { max: 30 })),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: user.name, phone: user.phone ?? "" },
  });
  const name = useWatch({ control: form.control, name: "name" });

  const update = useMutation({
    mutationFn: (body: Partial<{ name: string; phone: string | null; photoId: string | null }>) =>
      api.patch<User>("/account", body),
    onSuccess: (saved, body) => {
      queryClient.setQueryData(ACCOUNT_KEY, saved);
      form.reset({ name: saved.name, phone: saved.phone ?? "" });
      toast.success("photoId" in body ? t("pages.myProfile.photoUpdated") : t("pages.myProfile.saved"));
      // O nome e a fotografia do menu lateral vêm da sessão do servidor
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("pages.myProfile.details")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          id="account-form"
          onSubmit={form.handleSubmit((values) => update.mutate({ name: values.name, phone: values.phone || null }))}
          noValidate
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="account-photo">{t("pages.users.photo")}</FieldLabel>
              <ImageUpload
                id="account-photo"
                shape="round"
                value={user.photoId}
                onChange={(photoId) => update.mutate({ photoId })}
                disabled={update.isPending}
                placeholder={<span className="text-lg font-semibold text-muted-foreground">{initials(name || "?")}</span>}
              />
            </Field>
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="account-name">{t("pages.users.name")}</FieldLabel>
                  <Input id="account-name" autoComplete="name" {...field} aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Field>
              <FieldLabel htmlFor="account-email">{t("pages.users.email")}</FieldLabel>
              <Input id="account-email" value={user.email} disabled readOnly />
            </Field>
            <Controller
              control={form.control}
              name="phone"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="account-phone">{t("pages.users.phone")}</FieldLabel>
                  <Input id="account-phone" type="tel" autoComplete="tel" {...field} aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Field>
              <FieldLabel htmlFor="account-profile">{t("pages.users.profile")}</FieldLabel>
              <Input id="account-profile" value={user.profile.name} disabled readOnly />
            </Field>
            <RecordInfo record={user} />
            <div>
              <Button type="submit" disabled={update.isPending || !form.formState.isDirty}>
                {t("common.save")}
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function ChangePassword() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();

  const schema = z
    .object({
      currentPassword: z.string().min(1, t("validation.required")),
      newPassword: z.string().min(8, t("validation.minLength", { min: 8 })).max(128),
      confirmPassword: z.string(),
    })
    .refine((values) => values.newPassword === values.confirmPassword, {
      path: ["confirmPassword"],
      message: t("pages.myProfile.passwordsDontMatch"),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }: Values) =>
      api.post("/account/password", { currentPassword, newPassword }),
    onSuccess: () => {
      toast.success(t("pages.myProfile.passwordChanged"));
      form.reset();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "INVALID_CURRENT_PASSWORD") {
        form.setError("currentPassword", { message: errorMessage(error) }, { shouldFocus: true });
      } else {
        toast.error(errorMessage(error));
      }
    },
  });

  const field = (name: keyof Values, label: string, autoComplete: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field: input, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`pwd-${name}`}>{label}</FieldLabel>
          <Input id={`pwd-${name}`} type="password" autoComplete={autoComplete} {...input} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("pages.myProfile.changePassword")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form id="password-form" onSubmit={form.handleSubmit((values) => change.mutate(values))} noValidate>
          <FieldGroup>
            {field("currentPassword", t("pages.myProfile.currentPassword"), "current-password")}
            {field("newPassword", t("pages.myProfile.newPassword"), "new-password")}
            {field("confirmPassword", t("pages.myProfile.confirmPassword"), "new-password")}
            <div>
              <Button type="submit" disabled={change.isPending}>
                {t("pages.myProfile.changePassword")}
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
