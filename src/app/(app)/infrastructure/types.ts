import type { InfraType } from "@/components/infra-type-badge";

type Ref = { id: string; name: string };

/** Banco de dados do serviço (ou da aplicação) instalado num servidor. */
export interface InfrastructureDatabase extends Ref {
  /** Banco de dados de backup. */
  isBackup: boolean;
  dbms: Ref & { logoId: string | null };
  currentDbmsVersion: string | null;
  /** Serviço: todas as bases hospedadas. Aplicação: só as bases associadas à aplicação. */
  hostedDatabases: Ref[];
}

export interface InfrastructureServer extends Ref {
  ipAddress: string;
  infraType: InfraType;
  operatingSystem: Ref & { version: string; logoId: string | null };
  databases: InfrastructureDatabase[];
}

export interface InfrastructureEnvironment extends Ref {
  color: string;
  servers: InfrastructureServer[];
}

/** Diagrama de um serviço ou de uma aplicação. */
export type InfrastructureKind = "service" | "application";

/** Resposta de `GET /infrastructure?serviceId=` ou `?applicationId=` (espelha backend/src/modules/infrastructure). */
export interface InfrastructureMap {
  kind: InfrastructureKind;
  subject: Ref;
  environments: InfrastructureEnvironment[];
  totals: { environments: number; servers: number; databases: number; hostedDatabases: number };
}

/** Bases hospedadas de todos os bancos de dados do serviço no servidor. */
export function hostedCount(server: InfrastructureServer) {
  return server.databases.reduce((sum, database) => sum + database.hostedDatabases.length, 0);
}

/** O servidor tem algum banco de dados de backup do serviço. */
export function hasBackup(server: InfrastructureServer) {
  return server.databases.some((database) => database.isBackup);
}

/** "PostgreSQL 16.4" (ou só o nome, sem versão registada). */
export function dbmsLabel(database: InfrastructureDatabase) {
  return database.currentDbmsVersion ? `${database.dbms.name} ${database.currentDbmsVersion}` : database.dbms.name;
}

/** Texto legível sobre a cor do ambiente (preto ou branco, pelo contraste). */
export function readableOn(hex: string) {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!value) return "#ffffff";
  const channel = (index: number) => {
    const c = parseInt(value.slice(index, index + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  // Contraste com branco vs. com #141414
  return (1.05 / (luminance + 0.05)) >= ((luminance + 0.05) / 0.0569) ? "#ffffff" : "#141414";
}
