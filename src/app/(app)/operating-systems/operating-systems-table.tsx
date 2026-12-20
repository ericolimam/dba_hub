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
import { OperatingSystemForm, type OperatingSystem } from "./operating-system-form";
import { VendorOption, type VendorOptionData } from "@/components/vendor-option";

export function OperatingSystemsTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "operatingSystems", "create");
  const canEdit = can(user, "operatingSystems", "edit");
  const canDelete = can(user, "operatingSystems", "delete");
  const vendors = useOptions<VendorOptionData>("/vendors");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<OperatingSystem | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<OperatingSystem>[]>(
    () => [
      {
        id: "name",
        header: t("pages.operatingSystems.name"),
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
        id: "version",
        header: t("pages.operatingSystems.version"),
        sortKey: "version",
        groupValue: (row) => row.version,
        cell: (row) => row.version,
      },
      {
        id: "vendor",
        header: t("pages.operatingSystems.vendor"),
        sortKey: "vendor",
        groupValue: (row) => row.vendor.name,
        cell: (row) => <VendorOption vendor={row.vendor} />,
      },
      common.status<OperatingSystem>(),
      common.createdAt<OperatingSystem>(),
      common.createdBy<OperatingSystem>(),
    ],
    [t, common],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      common.statusFilter,
      {
        id: "vendorId",
        label: t("pages.operatingSystems.vendor"),
        options: (vendors.data ?? []).map((vendor) => ({ value: vendor.id, label: vendor.name })),
      },
    ],
    [common, vendors.data, t],
  );

  return (
    <>
      <DataTable<OperatingSystem>
        resource="/operating-systems"
        columns={columns}
        titleOf={(row) => `${row.name} ${row.version}`}
        defaultSort={{ key: "name", order: "asc" }}
        filters={filters}
        createLabel={t("pages.operatingSystems.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <OperatingSystemForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        operatingSystem={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
