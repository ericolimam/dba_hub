"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface NamedOption {
  id: string;
  name: string;
  active: boolean;
}

/**
 * Lista curta de um endpoint de opções (`{ data: T[] }`), para selects e filtros.
 * A chave começa pelo recurso (ex.: "/profiles"), por isso é invalidada quando o cadastro muda.
 */
export function useOptions<T = NamedOption>(resource: string, path = "/options", enabled = true) {
  return useQuery({
    queryKey: [resource, "options", path],
    queryFn: () => api.get<{ data: T[] }>(`${resource}${path}`),
    select: (result) => result.data,
    staleTime: 60_000,
    enabled,
  });
}
