"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useErrorMessage } from "@/hooks/use-error-message";
import { loginAction } from "@/lib/server/actions";

export function LoginForm({ callbackUrl, expired }: { callbackUrl: string; expired: boolean }) {
  const t = useTranslations("login");
  const errorMessage = useErrorMessage();
  const [state, formAction, pending] = useActionState(loginAction, undefined);

  return (
    <form action={formAction}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <FieldGroup>
        {state?.error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {errorMessage(state.error)}
          </p>
        ) : (
          expired && (
            <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {t("expired")}
            </p>
          )
        )}
        <Field>
          <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
          <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? t("submitting") : t("submit")}
        </Button>
      </FieldGroup>
    </form>
  );
}
