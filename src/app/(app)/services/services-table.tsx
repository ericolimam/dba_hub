"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/components/data-table/types";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { can } from "@/lib/session-user";
import { ServiceForm, type Service } from "./service-form";

export function ServicesTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "services", "create");
  const canEdit = can(user, "services", "edit");
  const canDelete = can(user, "services", "delete");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Service | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Service>[]>(
    () => [
      {
        id: "name",
        header: t("pages.services.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => <span className="font-medium">{row.name}</span>,
      },
      common.status<Service>(),
      common.createdAt<Service>(),
      common.createdBy<Service>(),
    ],
    [t, common],
  );

  return (
    <>
      <DataTable<Service>
        resource="/services"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={[common.statusFilter]}
        createLabel={t("pages.services.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <ServiceForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        service={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
