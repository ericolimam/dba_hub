"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { BackupBadge } from "@/components/backup-badge";
import { ReplicaBadge } from "@/components/replica-badge";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn, DataTableFilter } from "@/components/data-table/types";
import { EntityLogo } from "@/components/entity-logo";
import { EnvironmentBadge } from "@/components/environment-badge";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { OperatingSystemLabel } from "@/components/operating-system-label";
import { useOptions, type NamedOption } from "@/hooks/use-options";
import { api } from "@/lib/api-client";
import { can } from "@/lib/session-user";
import type { EnvironmentOptionData } from "../servers/server-form";
import { DatabasesExport } from "./databases-export";
import { HostedDatabasesHover } from "./hosted-databases-hover";
import { DatabaseForm, type Database, type DbmsOptionData, type ServerOptionData } from "./database-form";

export function DatabasesTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "databases", "create");
  const canEdit = can(user, "databases", "edit");
  const canDelete = can(user, "databases", "delete");
  const environments = useOptions<EnvironmentOptionData>("/environments");
  const servers = useOptions<ServerOptionData>("/servers");
  const dbms = useOptions<DbmsOptionData>("/dbms");
  const services = useOptions<NamedOption>("/services");
  // undefined = formulário fechado; null = novo
  const [open, setOpen] = useState<Database | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);
  const [justCreated, setJustCreated] = useState(false);
  // Aberto a partir do sino (/databases?database=<id>): mostra logo o separador das notas
  const linkedId = useSearchParams().get("database");
  const linked = useQuery({
    queryKey: ["/databases", linkedId, "record"],
    queryFn: () => api.get<Database>(`/databases/${linkedId}`),
    enabled: linkedId !== null,
  });
  const fromLink = open === undefined && linkedId !== null ? linked.data : undefined;
  const current = fromLink ?? open;
  const close = () => {
    setOpen(undefined);
    if (linkedId !== null) window.history.replaceState(null, "", "/databases");
  };

  const columns = useMemo<DataTableColumn<Database>[]>(
    () => [
      {
        id: "name",
        header: t("pages.databases.name"),
        sortKey: "name",
        hideable: false,
        groupValue: (row) => row.name,
        cell: (row) => <span className="font-medium">{row.name}</span>,
      },
      {
        id: "server",
        header: t("pages.databases.server"),
        sortKey: "server",
        groupValue: (row) => row.server.name,
        cell: (row) => (
          <span className="flex flex-col leading-tight">
            {row.server.name}
            <span className="font-mono text-xs text-muted-foreground">{row.server.ipAddress}</span>
          </span>
        ),
      },
      {
        id: "environment",
        header: t("pages.databases.environment"),
        sortKey: "environment",
        groupValue: (row) => row.environment.name,
        cell: (row) => <EnvironmentBadge environment={row.environment} />,
      },
      {
        id: "dbms",
        header: t("pages.databases.dbms"),
        sortKey: "dbms",
        groupValue: (row) => row.dbms.name,
        cell: (row) => (
          <span className="inline-flex items-center gap-2">
            <EntityLogo name={row.dbms.name} logoId={row.dbms.logoId} className="size-5 text-[8px]" />
            {row.dbms.name}
          </span>
        ),
      },
      {
        id: "isBackup",
        header: t("pages.databases.backup"),
        sortKey: "isBackup",
        groupValue: (row) => (row.isBackup ? t("pages.databases.backupYes") : t("pages.databases.backupNo")),
        cell: (row) =>
          row.isBackup ? (
            <BackupBadge />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "isReplica",
        header: t("pages.databases.replica"),
        sortKey: "isReplica",
        groupValue: (row) => (row.isReplica ? t("pages.databases.backupYes") : t("pages.databases.backupNo")),
        cell: (row) => (row.isReplica ? <ReplicaBadge /> : <span className="text-muted-foreground">—</span>),
      },
      {
        id: "hostedDatabaseCount",
        header: t("pages.databases.hostedDatabases"),
        cell: (row) => <HostedDatabasesHover database={row} />,
      },
      {
        id: "currentDbmsVersion",
        header: t("pages.databases.currentDbmsVersion"),
        groupValue: (row) => (row.currentDbmsVersion ? `${row.dbms.name} ${row.currentDbmsVersion}` : ""),
        cell: (row) => row.currentDbmsVersion ?? <span className="text-muted-foreground">—</span>,
      },
      {
        id: "currentOperatingSystem",
        header: t("pages.databases.currentOperatingSystem"),
        groupValue: (row) =>
          row.currentOperatingSystem ? `${row.currentOperatingSystem.name} ${row.currentOperatingSystem.version}` : "",
        cell: (row) =>
          row.currentOperatingSystem ? (
            <OperatingSystemLabel os={row.currentOperatingSystem} />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "services",
        header: t("pages.databases.services"),
        cell: (row) =>
          row.services.length > 0 ? (
            <span className="flex max-w-64 flex-wrap gap-1">
              {row.services.map((service) => (
                <span key={service.id} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
                  {service.name}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "description",
        header: t("common.description"),
        cell: (row) => (
          <span className="line-clamp-2 max-w-72 text-muted-foreground" title={row.description ?? undefined}>
            {row.description}
          </span>
        ),
      },
      common.status<Database>(),
      common.createdAt<Database>(),
      common.createdBy<Database>(),
    ],
    [t, common],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      common.statusFilter,
      {
        id: "backup",
        label: t("pages.databases.backup"),
        options: [
          { value: "true", label: t("pages.databases.backupYes") },
          { value: "false", label: t("pages.databases.backupNo") },
        ],
      },
      {
        id: "replica",
        label: t("pages.databases.replica"),
        options: [
          { value: "true", label: t("pages.databases.backupYes") },
          { value: "false", label: t("pages.databases.backupNo") },
        ],
      },
      {
        id: "environmentId",
        label: t("pages.databases.environment"),
        options: (environments.data ?? []).map((environment) => ({ value: environment.id, label: environment.name })),
      },
      {
        id: "serverId",
        label: t("pages.databases.server"),
        options: (servers.data ?? []).map((server) => ({ value: server.id, label: server.name })),
      },
      {
        id: "dbmsId",
        label: t("pages.databases.dbms"),
        options: (dbms.data ?? []).map((item) => ({ value: item.id, label: item.name })),
      },
      {
        id: "serviceId",
        label: t("pages.databases.services"),
        options: (services.data ?? []).map((service) => ({ value: service.id, label: service.name })),
      },
    ],
    [common, environments.data, servers.data, dbms.data, services.data, t],
  );

  return (
    <>
      <DataTable<Database>
        resource="/databases"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={filters}
        createLabel={t("pages.databases.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setJustCreated(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setJustCreated(false), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
        toolbarActions={(query) => <DatabasesExport query={query} />}
      />
      <DatabaseForm
        key={current === undefined ? "closed" : (current?.id ?? "new")}
        database={current}
        readOnly={fromLink ? !canEdit : readOnly}
        onClose={close}
        // Acabado de criar: reabre no separador das bases de dados (se puder editar)
        onCreated={(created) => (setReadOnly(!canEdit), setJustCreated(canEdit), setOpen(created))}
        initialTab={fromLink ? "notes" : justCreated ? "hostedDatabases" : "details"}
      />
    </>
  );
}
