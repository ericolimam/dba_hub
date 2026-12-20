"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn, DataTableFilter } from "@/components/data-table/types";
import { useOptions } from "@/hooks/use-options";
import { AuditDetails } from "./audit-details";
import { AUDIT_ACTIONS, AUDIT_MODULES, ActionBadge, type AuditEntry } from "./audit-shared";

const PERIODS = ["24h", "7d", "30d", "90d"] as const;

export function AuditTable() {
  const t = useTranslations();
  const format = useFormatter();
  const users = useOptions<{ id: string; name: string }>("/audit", "/users");
  const [open, setOpen] = useState<AuditEntry | undefined>(undefined);

  const columns = useMemo<DataTableColumn<AuditEntry>[]>(
    () => [
      {
        id: "occurredAt",
        header: t("pages.audit.occurredAt"),
        sortKey: "occurredAt",
        hideable: false,
        className: "whitespace-nowrap",
        cell: (row) => (
          <span className="font-medium tabular-nums">
            {format.dateTime(new Date(row.occurredAt), { dateStyle: "short", timeStyle: "medium" })}
          </span>
        ),
      },
      {
        id: "user",
        header: t("pages.audit.user"),
        sortKey: "userName",
        groupValue: (row) => row.userName,
        cell: (row) => row.userName,
      },
      {
        id: "action",
        header: t("pages.audit.action"),
        sortKey: "action",
        groupValue: (row) => t(`pages.audit.actions.${row.action}`),
        cell: (row) => <ActionBadge action={row.action} />,
      },
      {
        id: "module",
        header: t("pages.audit.module"),
        sortKey: "module",
        groupValue: (row) => t(`modules.${row.module}`),
        cell: (row) => t(`modules.${row.module}`),
      },
      {
        id: "entity",
        header: t("pages.audit.entity"),
        sortKey: "entityLabel",
        groupValue: (row) => row.entityLabel ?? "",
        cell: (row) => row.entityLabel,
      },
    ],
    [t, format],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      {
        id: "period",
        label: t("pages.audit.period"),
        options: PERIODS.map((period) => ({ value: period, label: t(`pages.audit.periods.${period}`) })),
      },
      {
        id: "module",
        label: t("pages.audit.module"),
        options: AUDIT_MODULES.map((module) => ({ value: module, label: t(`modules.${module}`) })),
      },
      {
        id: "action",
        label: t("pages.audit.action"),
        options: AUDIT_ACTIONS.map((action) => ({ value: action, label: t(`pages.audit.actions.${action}`) })),
      },
      {
        id: "userId",
        label: t("pages.audit.user"),
        options: (users.data ?? []).map((user) => ({ value: user.id, label: user.name })),
      },
    ],
    [t, users.data],
  );

  return (
    <>
      <DataTable<AuditEntry>
        resource="/audit"
        columns={columns}
        titleOf={(row) => `${t(`pages.audit.actions.${row.action}`)} · ${row.entityLabel ?? row.userName}`}
        defaultSort={{ key: "occurredAt", order: "desc" }}
        filters={filters}
        onEdit={setOpen}
        readOnly
      />
      <AuditDetails entry={open} onClose={() => setOpen(undefined)} />
    </>
  );
}
