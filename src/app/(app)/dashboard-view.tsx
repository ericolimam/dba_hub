"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { CpuIcon, DatabaseIcon, DatabaseZapIcon, ServerIcon } from "lucide-react";
import { BarList } from "@/components/dashboard/bar-list";
import { PieChart } from "@/components/dashboard/pie-chart";
import { StatTile } from "@/components/dashboard/stat-tile";
import { EntityLogo } from "@/components/entity-logo";
import { OperatingSystemLabel } from "@/components/operating-system-label";
import { Skeleton } from "@/components/ui/skeleton";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api } from "@/lib/api-client";

type Logo = { id: string; name: string; logoId: string | null };

/** Resposta de `GET /dashboard`: cada secção é null se o perfil não puder ver o módulo. */
interface DashboardStats {
  databases: {
    total: number;
    hostedDatabases: number;
    byEnvironment: { id: string; name: string; color: string; count: number }[];
    byDbms: (Logo & { count: number })[];
    dbmsVersions: { dbms: Logo; version: string | null; count: number }[];
  } | null;
  servers: {
    total: number;
    cores: number;
    cloud: number;
    onPrem: number;
    byOperatingSystem: (Logo & { version: string; count: number })[];
  } | null;
}

function DbmsName({ dbms, version }: { dbms: Logo; version?: string | null }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <EntityLogo name={dbms.name} logoId={dbms.logoId} className="size-5 text-[8px]" />
      <span className="truncate">
        {dbms.name}
        {version !== undefined && <span className="text-muted-foreground"> {version ?? "—"}</span>}
      </span>
    </span>
  );
}

/** Indicadores do catálogo (registos ativos), conforme as permissões do utilizador. */
export function DashboardView() {
  const t = useTranslations("pages.dashboard");
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const stats = useQuery({ queryKey: ["/dashboard"], queryFn: () => api.get<DashboardStats>("/dashboard") });

  if (stats.isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
    );
  }
  if (stats.isError || !stats.data) {
    return <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">{errorMessage(stats.error)}</p>;
  }

  const { databases, servers } = stats.data;
  const n = (value: number) => format.number(value);
  const databasesUnit = (count: number) => t("databasesCount", { count });
  const serversUnit = (count: number) => t("serversCount", { count });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {databases && (
          <>
            <StatTile
              icon={DatabaseIcon}
              label={t("databases")}
              value={n(databases.total)}
              detail={t("dbmsInUse", { count: databases.byDbms.length })}
              href="/databases"
            />
            <StatTile
              icon={DatabaseZapIcon}
              label={t("hostedDatabases")}
              value={n(databases.hostedDatabases)}
              detail={t("hostedDetail")}
              href="/databases"
            />
          </>
        )}
        {servers && (
          <>
            <StatTile
              icon={ServerIcon}
              label={t("servers")}
              value={n(servers.total)}
              detail={t("infraSplit", { cloud: servers.cloud, onPrem: servers.onPrem })}
              href="/servers"
            />
            <StatTile
              icon={CpuIcon}
              label={t("cores")}
              value={n(servers.cores)}
              detail={t("coresDetail")}
              href="/servers"
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {databases && (
          <>
            <PieChart
              title={t("byEnvironment")}
              description={t("byEnvironmentHint")}
              unit={databasesUnit}
              empty={t("empty")}
              items={databases.byEnvironment.map((environment) => ({
                key: environment.id,
                name: environment.name,
                value: environment.count,
                color: environment.color,
                label: environment.name,
              }))}
            />
            <BarList
              title={t("byDbms")}
              unit={databasesUnit}
              empty={t("empty")}
              items={databases.byDbms.map((dbms) => ({
                key: dbms.id,
                name: dbms.name,
                value: dbms.count,
                label: <DbmsName dbms={dbms} />,
              }))}
            />
            <BarList
              title={t("dbmsVersions")}
              description={t("dbmsVersionsHint")}
              unit={databasesUnit}
              empty={t("empty")}
              maxRows={10}
              items={databases.dbmsVersions.map((item) => ({
                key: `${item.dbms.id}|${item.version ?? ""}`,
                name: `${item.dbms.name} ${item.version ?? t("noVersion")}`,
                value: item.count,
                label: item.version ? (
                  <DbmsName dbms={item.dbms} version={item.version} />
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <DbmsName dbms={item.dbms} />
                    <span className="text-xs text-muted-foreground">{t("noVersion")}</span>
                  </span>
                ),
              }))}
            />
          </>
        )}
        {servers && (
          <BarList
            title={t("byOperatingSystem")}
            description={t("byOperatingSystemHint")}
            unit={serversUnit}
            empty={t("emptyServers")}
            maxRows={10}
            items={servers.byOperatingSystem.map((os) => ({
              key: os.id,
              name: `${os.name} ${os.version}`,
              value: os.count,
              label: <OperatingSystemLabel os={os} />,
            }))}
          />
        )}
      </div>
    </div>
  );
}
