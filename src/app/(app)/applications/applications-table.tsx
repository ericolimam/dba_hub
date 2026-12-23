"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/components/data-table/types";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { can } from "@/lib/session-user";
import { ApplicationForm, type Application } from "./application-form";

export function ApplicationsTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "applications", "create");
  const canEdit = can(user, "applications", "edit");
  const canDelete = can(user, "applications", "delete");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Application | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Application>[]>(
    () => [
      {
        id: "name",
        header: t("pages.applications.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => <span className="font-medium">{row.name}</span>,
      },
      {
        id: "description",
        header: t("common.description"),
        sortKey: "description",
        cell: (row) => <span className="line-clamp-1 text-muted-foreground">{row.description}</span>,
      },
      common.status<Application>(),
      common.createdAt<Application>(),
      common.createdBy<Application>(),
    ],
    [t, common],
  );

  return (
    <>
      <DataTable<Application>
        resource="/applications"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={[common.statusFilter]}
        createLabel={t("pages.applications.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <ApplicationForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        application={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
