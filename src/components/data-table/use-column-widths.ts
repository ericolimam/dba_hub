export type ColumnWidths = Record<string, number>;

export const MIN_COLUMN_WIDTH = 64;
export const MAX_COLUMN_WIDTH = 1200;

/** Prefixo das larguras guardadas no browser antes de passarem para as preferências do utilizador. */
export const LEGACY_STORAGE_PREFIX = "dba-hub:column-widths:";

/** Limita a largura; `min` permite manter uma coluna que já era mais estreita do que o mínimo. */
export function clampWidth(width: number, min = MIN_COLUMN_WIDTH) {
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(min, width)));
}

/** Larguras válidas de um valor qualquer (preferência guardada), ignorando o resto. */
export function sanitizeColumnWidths(value: unknown): ColumnWidths {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const widths: ColumnWidths = {};
  for (const [id, width] of Object.entries(value)) {
    if (typeof width === "number" && Number.isFinite(width) && width > 0) widths[id] = clampWidth(width, 1);
  }
  return widths;
}

/** Lê larguras em JSON (formato antigo do localStorage). */
export function parseColumnWidths(raw: string | null): ColumnWidths {
  if (!raw) return {};
  try {
    return sanitizeColumnWidths(JSON.parse(raw));
  } catch {
    return {};
  }
}
