"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, enabledLocales, isLocale } from "./config";

export async function setLocale(locale: string) {
  // Só os idiomas ativos (APP_LOCALES)
  if (!isLocale(locale) || !enabledLocales().includes(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
