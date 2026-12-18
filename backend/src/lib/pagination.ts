import { z } from "zod";

export const MAX_LIMIT = 200;
export const DEFAULT_LIMIT = 50;

/**
 * Query string comum às listagens: GET /recurso?limit=50&offset=0&q=texto&sort=name&order=asc&active=true
 * Cada módulo estende com os seus filtros e restringe `sort` às colunas permitidas.
 * Resposta: { data: T[], total: number }, obtida com prisma.$transaction([count, findMany]).
 */
export function listQuerySchema<const TSort extends readonly [string, ...string[]]>(sortFields: TSort) {
  return z.object({
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    offset: z.coerce.number().int().min(0).default(0),
    q: z.string().trim().min(1).max(100).optional(),
    sort: z.enum(sortFields).optional(),
    order: z.enum(["asc", "desc"]).default("asc"),
    active: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
  });
}

export interface ListParams<TSort extends string = string> {
  limit: number;
  offset: number;
  q?: string;
  sort?: TSort;
  order: "asc" | "desc";
  active?: boolean;
}

export interface Paginated<T> {
  data: T[];
  total: number;
}
