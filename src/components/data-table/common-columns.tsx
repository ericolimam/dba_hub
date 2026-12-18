"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { StatusBadge } from "@/components/status-badge";
import type { DataTableColumn, DataTableFilter } from "./types";

/** Campos comuns a todos os cadastros, tal como o backend os devolve. */
export interface RecordMeta {
  active: boolean;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
}

/** Colunas e filtro comuns a todos os cadastros: Estado, Data de cadastro e Utilizador de cadastro. */
export function useCommonColumns() {
  const t = useTranslations("common");
  const format = useFormatter();

  return useMemo(() => {
    function status<T extends Pick<RecordMeta, "active">>(): DataTableColumn<T> {
      return {
        id: "active",
        header: t("status"),
        sortKey: "active",
        groupValue: (row) => (row.active ? t("active") : t("inactive")),
        cell: (row) => <StatusBadge active={row.active} />,
      };
    }

    function createdAt<T extends Pick<RecordMeta, "createdAt">>(): DataTableColumn<T> {
      return {
        id: "createdAt",
        header: t("createdAt"),
        sortKey: "createdAt",
        className: "whitespace-nowrap",
        cell: (row) => format.dateTime(new Date(row.createdAt), { dateStyle: "short", timeStyle: "short" }),
      };
    }

    function createdBy<T extends Pick<RecordMeta, "createdBy">>(): DataTableColumn<T> {
      return {
        id: "createdBy",
        header: t("createdBy"),
        groupValue: (row) => row.createdBy?.name ?? t("system"),
        cell: (row) => row.createdBy?.name ?? <span className="text-muted-foreground">{t("system")}</span>,
      };
    }

    const statusFilter: DataTableFilter = {
      id: "active",
      label: t("status"),
      options: [
        { value: "true", label: t("active") },
        { value: "false", label: t("inactive") },
      ],
    };

    return { status, createdAt, createdBy, statusFilter };
  }, [t, format]);
}
