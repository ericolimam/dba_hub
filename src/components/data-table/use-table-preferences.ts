"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api } from "@/lib/api-client";
import { LEGACY_STORAGE_PREFIX, parseColumnWidths, sanitizeColumnWidths, type ColumnWidths } from "./use-column-widths";

/** Preferências de uma lista: colunas ocultas e larguras. */
export interface TablePreferences {
  hidden: string[];
  widths: ColumnWidths;
}

type PreferenceMap = { data: Record<string, unknown> };

/** Espera antes de gravar: vários cliques seguidos dão um só pedido. */
const SAVE_DELAY = 400;

export function sanitizeTablePreferences(value: unknown): TablePreferences {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const hidden = Array.isArray(record.hidden)
    ? [...new Set(record.hidden.filter((id): id is string => typeof id === "string"))]
    : [];
  return { hidden, widths: sanitizeColumnWidths(record.widths) };
}

const isEmpty = (preferences: TablePreferences) =>
  preferences.hidden.length === 0 && Object.keys(preferences.widths).length === 0;

/** Todas as preferências do utilizador (pedidas uma vez por sessão). */
function usePreferenceMap() {
  const user = useCurrentUser();
  const queryKey = useMemo(() => ["/preferences", user.id], [user.id]);
  const query = useQuery({
    queryKey,
    queryFn: () => api.get<PreferenceMap>("/preferences"),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return { query, queryKey };
}

/**
 * Colunas ocultas e larguras de uma lista, guardadas por utilizador no backend (`/preferences`),
 * para aparecerem iguais sempre que entra, em qualquer computador.
 */
export function useTablePreferences(resource: string) {
  const key = `table:${resource}`;
  const { query, queryKey } = usePreferenceMap();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const errorMessageRef = useRef(errorMessage);
  useEffect(() => {
    errorMessageRef.current = errorMessage;
  });
  const stored = query.data?.data[key];
  const preferences = useMemo(() => sanitizeTablePreferences(stored), [stored]);

  // Gravação com atraso; ao sair da página grava logo o que estiver pendente
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; value: TablePreferences } | null>(null);
  const flush = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    clearTimeout(current.timer);
    pending.current = null;
    api
      .put("/preferences", { key, value: isEmpty(current.value) ? null : current.value })
      .catch((error: unknown) => toast.error(errorMessageRef.current(error)));
  }, [key]);
  useEffect(() => flush, [flush]);

  const save = useCallback(
    (next: TablePreferences) => {
      // Atualiza já o ecrã (e as outras listas que leiam a mesma cache)
      queryClient.setQueryData<PreferenceMap>(queryKey, (old) => {
        const data = { ...old?.data };
        if (isEmpty(next)) delete data[key];
        else data[key] = next;
        return { data };
      });
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = { value: next, timer: setTimeout(flush, SAVE_DELAY) };
    },
    [queryClient, queryKey, key, flush],
  );

  // Larguras que ficaram no browser (versão anterior): passam para as preferências do utilizador
  useEffect(() => {
    if (!query.isSuccess) return;
    const legacyKey = LEGACY_STORAGE_PREFIX + resource;
    let legacy: ColumnWidths = {};
    try {
      legacy = parseColumnWidths(window.localStorage.getItem(legacyKey));
      window.localStorage.removeItem(legacyKey);
    } catch {
      return;
    }
    if (Object.keys(legacy).length > 0 && Object.keys(preferences.widths).length === 0) {
      save({ ...preferences, widths: legacy });
    }
  }, [query.isSuccess, resource, preferences, save]);

  const hidden = useMemo(() => new Set(preferences.hidden), [preferences.hidden]);

  return {
    /** Falso enquanto as preferências não chegaram (evita mostrar e logo esconder colunas). */
    ready: !query.isPending,
    hidden,
    widths: preferences.widths,
    setHidden: (next: Set<string>) => save({ ...preferences, hidden: [...next] }),
    setWidths: (next: ColumnWidths | null) => save({ ...preferences, widths: next ?? {} }),
  };
}
