"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn, DataTableFilter } from "@/components/data-table/types";
import { EnvironmentBadge } from "@/components/environment-badge";
import { INFRA_TYPES, InfraTypeBadge } from "@/components/infra-type-badge";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { OperatingSystemLabel, type OperatingSystemOptionData } from "@/components/operating-system-label";
import { useOptions } from "@/hooks/use-options";
import { can } from "@/lib/session-user";
import { ServerForm, type EnvironmentOptionData, type Server } from "./server-form";

export function ServersTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "servers", "create");
  const canEdit = can(user, "servers", "edit");
  const canDelete = can(user, "servers", "delete");
  const environments = useOptions<EnvironmentOptionData>("/environments");
  const operatingSystems = useOptions<OperatingSystemOptionData>("/operating-systems");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Server | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Server>[]>(
    () => [
      {
        id: "name",
        header: t("pages.servers.name"),
        sortKey: "name",
        hideable: false,
        groupValue: (row) => row.name,
        cell: (row) => <span className="font-medium">{row.name}</span>,
      },
      {
        id: "ipAddress",
        header: t("pages.servers.ipAddress"),
        sortKey: "ipAddress",
        cell: (row) => <span className="font-mono text-xs">{row.ipAddress}</span>,
      },
      {
        id: "environment",
        header: t("pages.servers.environment"),
        sortKey: "environment",
        groupValue: (row) => row.environment.name,
        cell: (row) => <EnvironmentBadge environment={row.environment} />,
      },
      {
        id: "operatingSystem",
        header: t("pages.servers.operatingSystem"),
        sortKey: "operatingSystem",
        groupValue: (row) => `${row.operatingSystem.name} ${row.operatingSystem.version}`,
        cell: (row) => <OperatingSystemLabel os={row.operatingSystem} />,
      },
      {
        id: "cpuCount",
        header: t("pages.servers.cpuCount"),
        sortKey: "cpuCount",
        className: "text-right tabular-nums",
        cell: (row) => row.cpuCount,
      },
      {
        id: "coresPerSocket",
        header: t("pages.servers.coresPerSocket"),
        sortKey: "coresPerSocket",
        className: "text-right tabular-nums",
        cell: (row) => row.coresPerSocket,
      },
      {
        id: "totalCores",
        header: t("pages.servers.totalCores"),
        className: "text-right tabular-nums",
        cell: (row) => row.cpuCount * row.coresPerSocket,
      },
      {
        id: "infraType",
        header: t("pages.servers.infraType"),
        sortKey: "infraType",
        groupValue: (row) => t(`pages.servers.infra.${row.infraType}`),
        cell: (row) => <InfraTypeBadge type={row.infraType} />,
      },
      {
        id: "databaseCount",
        header: t("pages.servers.databaseCount"),
        className: "text-right tabular-nums",
        cell: (row) => row.databaseCount,
      },
      common.status<Server>(),
      common.createdAt<Server>(),
      common.createdBy<Server>(),
    ],
    [t, common],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      common.statusFilter,
      {
        id: "environmentId",
        label: t("pages.servers.environment"),
        options: (environments.data ?? []).map((environment) => ({ value: environment.id, label: environment.name })),
      },
      {
        id: "operatingSystemId",
        label: t("pages.servers.operatingSystem"),
        options: (operatingSystems.data ?? []).map((os) => ({ value: os.id, label: `${os.name} ${os.version}` })),
      },
      {
        id: "infraType",
        label: t("pages.servers.infraType"),
        options: INFRA_TYPES.map((type) => ({ value: type, label: t(`pages.servers.infra.${type}`) })),
      },
    ],
    [common, environments.data, operatingSystems.data, t],
  );

  return (
    <>
      <DataTable<Server>
        resource="/servers"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={filters}
        createLabel={t("pages.servers.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <ServerForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        server={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
