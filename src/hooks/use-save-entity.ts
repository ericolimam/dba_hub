"use client";

import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { useErrorMessage } from "@/hooks/use-error-message";
import { ApiError, api } from "@/lib/api-client";

interface Options<TValues extends FieldValues, TEntity> {
  /** Endpoint da coleção (ex.: "/companies"); também invalida a cache do DataTable. */
  resource: string;
  /** null/undefined = criar (POST); com id = editar (PATCH). */
  entityId: string | null | undefined;
  form: UseFormReturn<TValues>;
  /** Códigos de erro do backend que pertencem a um campo (ficam junto ao campo em vez de toast). */
  fieldErrors?: Partial<Record<string, Path<TValues>>>;
  /** Transforma os valores do formulário no corpo do pedido. */
  toBody?: (values: TValues) => unknown;
  /** Passo extra depois de gravar (ex.: definir a password de um utilizador). */
  afterSave?: (saved: TEntity, values: TValues) => Promise<unknown>;
  onSaved: (saved: TEntity) => void;
}

/** Gravação padrão dos formulários de cadastro: POST/PATCH, toast, invalidação da lista e erros por campo. */
export function useSaveEntity<TValues extends FieldValues, TEntity = unknown>({
  resource,
  entityId,
  form,
  fieldErrors = {},
  toBody = (values) => values,
  afterSave,
  onSaved,
}: Options<TValues, TEntity>) {
  const t = useTranslations("common");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: TValues) => {
      const saved = entityId
        ? await api.patch<TEntity>(`${resource}/${entityId}`, toBody(values))
        : await api.post<TEntity>(resource, toBody(values));
      if (afterSave) await afterSave(saved, values);
      return saved;
    },
    onSuccess: async (saved) => {
      toast.success(t("saved"));
      await queryClient.invalidateQueries({ queryKey: [resource] });
      onSaved(saved);
    },
    onError: (error) => {
      const field = error instanceof ApiError ? fieldErrors[error.code] : undefined;
      if (field) form.setError(field, { message: errorMessage(error) }, { shouldFocus: true });
      else toast.error(errorMessage(error));
    },
  });
}
