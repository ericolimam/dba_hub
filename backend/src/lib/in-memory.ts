import type { ListParams, Paginated } from "./pagination.js";

type Comparable = string | number | boolean | Date | null | undefined;

/**
 * Lista em memória com o mesmo comportamento dos repositories Prisma:
 * filtro de estado, pesquisa sem distinção de maiúsculas, ordenação e paginação. Só para testes.
 */
export function listInMemory<T extends { active: boolean }, TSort extends string>(
  items: T[],
  params: ListParams<TSort>,
  options: {
    defaultSort: TSort;
    searchIn: (item: T) => string[];
    sortValue: (item: T, sort: TSort) => Comparable;
    where?: (item: T) => boolean;
  },
): Paginated<T> {
  const sort = params.sort ?? options.defaultSort;
  const direction = params.order === "desc" ? -1 : 1;
  const q = params.q?.toLowerCase();
  const filtered = items
    .filter((item) => params.active === undefined || item.active === params.active)
    .filter((item) => !q || options.searchIn(item).some((text) => text.toLowerCase().includes(q)))
    .filter((item) => !options.where || options.where(item))
    .sort((a, b) => compare(options.sortValue(a, sort), options.sortValue(b, sort)) * direction);
  return { data: filtered.slice(params.offset, params.offset + params.limit), total: filtered.length };
}

function compare(a: Comparable, b: Comparable): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === null || x === undefined) return 1;
  if (y === null || y === undefined) return -1;
  return x < y ? -1 : 1;
}

export function sameText(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}
