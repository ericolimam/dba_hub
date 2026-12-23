"use client";

import { useTranslations } from "next-intl";
import { DatabaseIcon, WaypointsIcon } from "lucide-react";
import { BackupBadge } from "@/components/backup-badge";
import { DatabaseServerIllustration } from "@/components/database-server-illustration";
import { EntityLogo } from "@/components/entity-logo";
import { InfraTypeBadge } from "@/components/infra-type-badge";
import { OperatingSystemLabel } from "@/components/operating-system-label";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import {
  dbmsLabel,
  hasBackup,
  hostedCount,
  readableOn,
  type InfrastructureEnvironment,
  type InfrastructureKind,
  type InfrastructureMap,
  type InfrastructureServer,
} from "./types";

/** Posição horizontal da linha de cada ambiente (px), como numa linha de metro. */
const LINE_X = 20;
/** Distância do topo do item à estação (centro do círculo), alinhada com o nome do servidor. */
const STATION_Y = 30;
const NEUTRAL = "var(--color-muted-foreground)";

/**
 * Diagrama do serviço (ou da aplicação): o serviço no topo, uma linha por ambiente (na cor do ambiente)
 * e uma estação por servidor. Passar o rato (ou focar) num servidor mostra as bases hospedadas.
 */
export function InfrastructureDiagram({ map }: { map: InfrastructureMap }) {
  const t = useTranslations("pages.infrastructure");
  const { environments, totals, kind } = map;

  return (
    <figure className="flex flex-col" aria-label={t("diagramLabel", { name: map.subject.name, kind })}>
      {/* Serviço */}
      <div className="border-brand flex max-w-full items-center gap-3 self-start rounded-lg border-l-4 bg-[#141414] px-4 py-2.5 text-white shadow-sm">
        <WaypointsIcon className="text-brand size-5 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-[11px] tracking-wide text-white/70 uppercase">
            {kind === "application" ? t("application") : t("service")}
          </p>
          <p className="font-heading truncate text-base font-semibold">{map.subject.name}</p>
        </div>
        <p className="ml-4 hidden text-xs text-white/75 sm:block">
          {t("summary", {
            environments: totals.environments,
            servers: totals.servers,
            databases: totals.databases,
            hosted: totals.hostedDatabases,
            kind,
          })}
        </p>
      </div>

      {/* Ligação do serviço às linhas dos ambientes */}
      <span
        aria-hidden
        className="h-6 w-1 rounded-full"
        style={{ marginLeft: LINE_X - 2, background: NEUTRAL, opacity: 0.35 }}
      />

      <div className="flex overflow-x-auto pb-2">
        {environments.map((environment, index) => (
          <EnvironmentLine
            key={environment.id}
            environment={environment}
            kind={kind}
            first={index === 0}
            last={index === environments.length - 1}
          />
        ))}
      </div>
    </figure>
  );
}

function EnvironmentLine({
  environment,
  kind,
  first,
  last,
}: {
  environment: InfrastructureEnvironment;
  kind: InfrastructureKind;
  first: boolean;
  last: boolean;
}) {
  const t = useTranslations("pages.infrastructure");
  const connector = { background: NEUTRAL, opacity: 0.35 };

  return (
    <section className="relative min-w-[18rem] flex-1 pt-6 pr-5" aria-label={environment.name}>
      {/* Barramento horizontal entre ambientes e descida até à linha */}
      {!(first && last) && (
        <span
          aria-hidden
          className="absolute top-0 h-1"
          style={{ ...connector, left: first ? LINE_X - 2 : 0, right: last ? `calc(100% - ${LINE_X + 2}px)` : 0 }}
        />
      )}
      <span aria-hidden className="absolute top-0 h-6 w-1" style={{ ...connector, left: LINE_X - 2 }} />

      <h2
        className="relative inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-sm font-semibold shadow-xs"
        style={{ background: environment.color, color: readableOn(environment.color) }}
      >
        {environment.name}
        <span className="text-xs font-normal">{t("serversCount", { count: environment.servers.length })}</span>
      </h2>

      <ol>
        {environment.servers.map((server, index) => (
          <li key={server.id} className="relative pt-3 pl-11">
            {/* Troço da linha até à estação e, se não for o último, até ao seguinte */}
            <span
              aria-hidden
              className="absolute top-0 w-1"
              style={{ left: LINE_X - 2, height: STATION_Y, background: environment.color }}
            />
            {index < environment.servers.length - 1 && (
              <span
                aria-hidden
                className="absolute bottom-0 w-1"
                style={{ left: LINE_X - 2, top: STATION_Y, background: environment.color }}
              />
            )}
            <span
              aria-hidden
              className="bg-background absolute size-3.5 rounded-full border-[3px]"
              style={{ left: LINE_X - 7, top: STATION_Y - 7, borderColor: environment.color }}
            />
            <span
              aria-hidden
              className="absolute h-0.5"
              style={{ left: LINE_X + 7, width: 44 - LINE_X - 7, top: STATION_Y - 1, background: environment.color }}
            />
            <ServerNode server={server} color={environment.color} kind={kind} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function ServerNode({ server, color, kind }: { server: InfrastructureServer; color: string; kind: InfrastructureKind }) {
  const t = useTranslations("pages.infrastructure");
  const tDatabases = useTranslations("pages.databases");
  const hosted = hostedCount(server);
  const backup = hasBackup(server);

  return (
    <HoverCard>
      <HoverCardTrigger
        // O nome acessível é o próprio conteúdo do cartão (nome, IP, SO, SGBD e bases hospedadas)
        render={<button type="button" />}
        className="group/server bg-card focus-visible:ring-ring/50 flex w-full gap-3 rounded-lg border border-l-[3px] p-3 text-left text-sm shadow-xs transition-shadow outline-none hover:shadow-md focus-visible:ring-3"
        style={{ borderLeftColor: color }}
      >
        <span className="flex shrink-0 flex-col items-center gap-1.5">
          <DatabaseServerIllustration
            accent={color}
            className="text-foreground h-[4.5rem] w-14 transition-transform group-hover/server:-translate-y-0.5"
          />
          {/* Servidor com bancos de dados de backup do serviço. Para leitores de ecrã, o texto
              fica a seguir ao nome do servidor (o nome acessível do cartão começa pelo servidor). */}
          {backup && <BackupBadge aria-hidden className="px-1 text-[11px]" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0 truncate font-semibold">
              {server.name}
              {backup && <span className="sr-only"> ({tDatabases("backup")})</span>}
            </span>
            <InfraTypeBadge type={server.infraType} />
          </span>
          <span className="text-muted-foreground mt-0.5 block font-mono text-xs">{server.ipAddress}</span>

          <span className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="text-muted-foreground">{t("os")}</span>
            <OperatingSystemLabel os={server.operatingSystem} />
            <span className="text-muted-foreground self-start pt-0.5">{t("dbms")}</span>
            <span className="flex min-w-0 flex-col gap-1">
              {server.databases.map((database) => (
                <span key={database.id} className="flex min-w-0 items-center gap-2">
                  <EntityLogo name={database.dbms.name} logoId={database.dbms.logoId} className="size-5 text-[8px]" />
                  <span className="truncate">
                    {dbmsLabel(database)}
                    <span className="text-muted-foreground"> · {database.name}</span>
                  </span>
                </span>
              ))}
            </span>
          </span>

          <span
            className={cn(
              "mt-2.5 flex items-center gap-1.5 border-t pt-2 text-xs",
              hosted === 0 ? "text-muted-foreground" : "text-foreground",
            )}
          >
            <DatabaseIcon className={cn("size-3.5", hosted > 0 && "dark:text-brand text-amber-500")} aria-hidden />
            {t("hostedCount", { count: hosted, kind })}
          </span>
          {/* Na aplicação, os nomes das bases associadas ficam visíveis no próprio cartão */}
          {kind === "application" && hosted > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {server.databases.flatMap((database) =>
                database.hostedDatabases.map((entry) => (
                  <span
                    key={entry.id}
                    className="bg-muted text-foreground inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-xs"
                  >
                    <DatabaseIcon className="text-muted-foreground size-3 shrink-0" aria-hidden />
                    <span className="truncate">{entry.name}</span>
                  </span>
                )),
              )}
            </span>
          )}
        </span>
      </HoverCardTrigger>

      <HoverCardContent side="right" align="start" className="w-80">
        <div className="mb-2 border-b pb-2">
          <p className="font-medium">{t("hostedTitle", { kind })}</p>
          <p className="text-muted-foreground text-xs">
            {server.name}
            <span className="font-mono"> ({server.ipAddress})</span>
          </p>
        </div>
        {hosted === 0 ? (
          <p className="text-muted-foreground py-2 text-center text-xs">{t("hostedEmpty", { kind })}</p>
        ) : (
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {server.databases
              .filter((database) => database.hostedDatabases.length > 0)
              .map((database) => (
                <div key={database.id}>
                  {/* Com mais de um banco de dados no servidor, agrupa pelo banco */}
                  {server.databases.length > 1 && (
                    <p className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs font-medium">
                      <EntityLogo
                        name={database.dbms.name}
                        logoId={database.dbms.logoId}
                        className="size-4 text-[7px]"
                      />
                      {database.name} · {dbmsLabel(database)}
                    </p>
                  )}
                  <ul className="space-y-1">
                    {database.hostedDatabases.map((entry) => (
                      <li key={entry.id} className="flex items-center gap-2">
                        <DatabaseIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{entry.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}
        {hosted > 0 && (
          <p className="text-muted-foreground mt-2 border-t pt-2 text-right text-xs">
            {t("hostedCount", { count: hosted, kind })}
          </p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
