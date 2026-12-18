"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";

export type LoginState = { error?: string } | undefined;

/** Só aceita caminhos internos, para evitar open redirect via ?callbackUrl. */
function safeCallback(value: FormDataEntryValue | null): string {
  const url = typeof value === "string" ? value : "";
  return url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\") ? url : "/";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: safeCallback(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        const code = (error as AuthError & { code?: string }).code;
        return { error: code === "USER_INACTIVE" || code === "TOO_MANY_ATTEMPTS" ? code : "INVALID_CREDENTIALS" };
      }
      return { error: "LOGIN_FAILED" };
    }
    throw error; // inclui o redirect de sucesso
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
