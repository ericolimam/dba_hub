"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/components/data-table/types";
import { EnvironmentBadge } from "@/components/environment-badge";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { can } from "@/lib/session-user";
import { EnvironmentForm, type Environment } from "./environment-form";

export function EnvironmentsTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "environments", "create");
  const canEdit = can(user, "environments", "edit");
  const canDelete = can(user, "environments", "delete");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Environment | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Environment>[]>(
    () => [
      {
        id: "name",
        header: t("pages.environments.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => <EnvironmentBadge environment={row} className="text-sm" />,
      },
      {
        id: "color",
        header: t("pages.environments.color"),
        cell: (row) => <span className="font-mono text-xs text-muted-foreground uppercase">{row.color}</span>,
      },
      common.status<Environment>(),
      common.createdAt<Environment>(),
      common.createdBy<Environment>(),
    ],
    [t, common],
  );

  return (
    <>
      <DataTable<Environment>
        resource="/environments"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={[common.statusFilter]}
        createLabel={t("pages.environments.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <EnvironmentForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        environment={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
