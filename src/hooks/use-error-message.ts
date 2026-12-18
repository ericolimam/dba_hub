"use client";

import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api-client";

/** Converte um erro (ApiError com code do backend, ou o próprio code) numa mensagem traduzida. */
export function useErrorMessage() {
  const t = useTranslations("errors");
  return (error: unknown): string => {
    const code = error instanceof ApiError ? error.code : typeof error === "string" ? error : undefined;
    return code && t.has(code as never) ? t(code as never) : t("generic");
  };
}
