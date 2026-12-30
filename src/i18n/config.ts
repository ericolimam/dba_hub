/** Idiomas com tradução em messages/ (todos continuam mantidos, mesmo os que estão desativados). */
export const LOCALES = ["pt", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * Idiomas ativos quando APP_LOCALES não está definida: só o inglês.
 * Para voltar aos três idiomas, definir APP_LOCALES=pt,en,es no .env.local e reiniciar (o primeiro é o idioma por omissão).
 */
export const FALLBACK_LOCALES: readonly Locale[] = ["en"];
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const LOCALE_LABELS: Record<Locale, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Idiomas ativos, pela ordem de APP_LOCALES (ex.: "pt,en,es"); valores desconhecidos são ignorados.
 * Com um só idioma, o seletor de idioma não aparece.
 */
export function enabledLocales(value: string | undefined = process.env.APP_LOCALES): Locale[] {
  const locales = [...new Set((value ?? "").split(",").map((item) => item.trim().toLowerCase()))].filter(isLocale);
  return locales.length > 0 ? locales : [...FALLBACK_LOCALES];
}

/** Idioma a usar: o guardado no cookie, se estiver ativo; senão o primeiro dos ativos. */
export function resolveLocale(stored: string | undefined, enabled: readonly Locale[] = enabledLocales()): Locale {
  return isLocale(stored) && enabled.includes(stored) ? stored : enabled[0]!;
}
