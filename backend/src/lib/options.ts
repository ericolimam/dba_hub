/** Registo resumido de um cadastro para selects e filtros (`GET /<recurso>/options`). */
export interface CatalogOption {
  id: string;
  name: string;
  active: boolean;
  [extra: string]: unknown;
}

/** Versão em memória (testes): ordena por nome e acrescenta os campos extra de cada opção. */
export function toOptions<T extends { id: string; name: string; active: boolean }>(
  items: readonly T[],
  extra: (item: T) => Record<string, unknown> = () => ({}),
): CatalogOption[] {
  return [...items]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => ({ id: item.id, name: item.name, active: item.active, ...extra(item) }));
}
