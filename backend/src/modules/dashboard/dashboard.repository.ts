import type { InfraType, PrismaClient } from "@prisma/client";
import type { DatabaseRepository } from "../databases/databases.repository.js";
import type { EnvironmentRepository } from "../environments/environments.repository.js";
import type { ServerRepository } from "../servers/servers.repository.js";

/** Banco de dados ativo, reduzido ao que o dashboard agrega. */
export interface DatabaseFact {
  environment: { id: string; name: string; color: string };
  dbms: { id: string; name: string; logoId: string | null };
  currentDbmsVersion: string | null;
  hostedDatabaseCount: number;
}

/** Servidor ativo, reduzido ao que o dashboard agrega. */
export interface ServerFact {
  operatingSystem: { id: string; name: string; version: string; logoId: string | null };
  cpuCount: number;
  coresPerSocket: number;
  infraType: InfraType;
}

export interface DashboardRepository {
  databaseFacts(): Promise<DatabaseFact[]>;
  serverFacts(): Promise<ServerFact[]>;
  /** Ambientes ativos (aparecem no gráfico mesmo sem bancos de dados). */
  environments(): Promise<{ id: string; name: string; color: string }[]>;
}

export class PrismaDashboardRepository implements DashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async databaseFacts() {
    const rows = await this.prisma.database.findMany({
      where: { active: true },
      select: {
        server: { select: { environment: { select: { id: true, name: true, color: true } } } },
        dbms: { select: { id: true, name: true, logoId: true } },
        dbmsVersions: { where: { isCurrent: true }, select: { version: true }, take: 1 },
        _count: { select: { hostedDatabases: true } },
      },
    });
    return rows.map((row) => ({
      environment: row.server.environment,
      dbms: row.dbms,
      currentDbmsVersion: row.dbmsVersions[0]?.version ?? null,
      hostedDatabaseCount: row._count.hostedDatabases,
    }));
  }

  serverFacts() {
    return this.prisma.server.findMany({
      where: { active: true },
      select: {
        operatingSystem: { select: { id: true, name: true, version: true, logoId: true } },
        cpuCount: true,
        coresPerSocket: true,
        infraType: true,
      },
    });
  }

  environments() {
    return this.prisma.environment.findMany({
      where: { active: true },
      select: { id: true, name: true, color: true },
      orderBy: { name: "asc" },
    });
  }
}

const ALL = { limit: Number.MAX_SAFE_INTEGER, offset: 0, order: "asc" as const, active: true };

/** Versão em memória (testes): lê dos repositórios em memória dos outros módulos. */
export class InMemoryDashboardRepository implements DashboardRepository {
  constructor(
    private readonly deps: {
      databases: DatabaseRepository;
      servers: ServerRepository;
      environments: EnvironmentRepository;
    },
  ) {}

  async databaseFacts() {
    return (await this.deps.databases.list(ALL)).data;
  }

  async serverFacts() {
    return (await this.deps.servers.list(ALL)).data;
  }

  async environments() {
    return (await this.deps.environments.list(ALL)).data;
  }
}
