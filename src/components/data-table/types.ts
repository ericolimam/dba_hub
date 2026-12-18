import type { ReactNode } from "react";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Campo de ordenação no backend (`sort=`). Sem ele, a coluna não é ordenável. */
  sortKey?: string;
  /** Texto usado para "Agrupar por". Sem ele, a coluna não é agrupável. */
  groupValue?: (row: T) => string;
  /** Pode ser ocultada no seletor de colunas (por omissão: sim). */
  hideable?: boolean;
  className?: string;
}

/** Filtro simples de opções, enviado ao backend como `<id>=<value>`. */
export interface DataTableFilter {
  id: string;
  label: string;
  options: { value: string; label: string }[];
}

export type ViewMode = "list" | "cards" | "split";

export interface SortState {
  key: string;
  order: "asc" | "desc";
}
