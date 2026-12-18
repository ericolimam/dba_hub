"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/components/data-table/types";
import { EntityLogo } from "@/components/entity-logo";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { can } from "@/lib/session-user";
import { VendorForm, type Vendor } from "./vendor-form";

export function VendorsTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "vendors", "create");
  const canEdit = can(user, "vendors", "edit");
  const canDelete = can(user, "vendors", "delete");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Vendor | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Vendor>[]>(
    () => [
      {
        id: "name",
        header: t("pages.vendors.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => (
          <span className="inline-flex items-center gap-2 font-medium">
            <EntityLogo name={row.name} logoId={row.logoId} />
            {row.name}
          </span>
        ),
      },
      common.status<Vendor>(),
      common.createdAt<Vendor>(),
      common.createdBy<Vendor>(),
    ],
    [t, common],
  );

  return (
    <>
      <DataTable<Vendor>
        resource="/vendors"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={[common.statusFilter]}
        createLabel={t("pages.vendors.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <VendorForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        vendor={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
