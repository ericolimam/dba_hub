"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn, DataTableFilter } from "@/components/data-table/types";
import { EntityLogo } from "@/components/entity-logo";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useOptions } from "@/hooks/use-options";
import { can } from "@/lib/session-user";
import { DbmsForm, type Dbms } from "./dbms-form";
import type { VendorOptionData } from "@/components/vendor-option";

export function DbmsTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "dbms", "create");
  const canEdit = can(user, "dbms", "edit");
  const canDelete = can(user, "dbms", "delete");
  const vendors = useOptions<VendorOptionData>("/vendors");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Dbms | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Dbms>[]>(
    () => [
      {
        id: "name",
        header: t("pages.dbms.name"),
        sortKey: "name",
        hideable: false,
        groupValue: (row) => row.name,
        cell: (row) => (
          <span className="inline-flex items-center gap-2 font-medium">
            <EntityLogo name={row.name} logoId={row.logoId} />
            {row.name}
          </span>
        ),
      },
      {
        id: "vendor",
        header: t("pages.dbms.vendor"),
        sortKey: "vendor",
        groupValue: (row) => row.vendor?.name ?? "",
        // Só o nome: na lista de SGBD o único logótipo é o do próprio SGBD
        cell: (row) => row.vendor?.name,
      },
      common.status<Dbms>(),
      common.createdAt<Dbms>(),
      common.createdBy<Dbms>(),
    ],
    [t, common],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      common.statusFilter,
      {
        id: "vendorId",
        label: t("pages.dbms.vendor"),
        options: (vendors.data ?? []).map((vendor) => ({ value: vendor.id, label: vendor.name })),
      },
    ],
    [common, vendors.data, t],
  );

  return (
    <>
      <DataTable<Dbms>
        resource="/dbms"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={filters}
        createLabel={t("pages.dbms.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <DbmsForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        dbms={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
