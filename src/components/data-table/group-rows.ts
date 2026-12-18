/** Agrupa linhas mantendo a ordem de primeira ocorrência de cada grupo (a ordenação do servidor é preservada). */
export function groupRows<T>(rows: readonly T[], keyOf: (row: T) => string): { key: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }
  return [...groups].map(([key, items]) => ({ key, rows: items }));
}

/** "A exibir X–Y de Z" para paginação por offset. */
export function pageRange(page: number, pageSize: number, total: number) {
  if (total === 0) return { from: 0, to: 0 };
  const from = page * pageSize + 1;
  return { from, to: Math.min(from + pageSize - 1, total) };
}
