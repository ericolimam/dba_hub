import type { InfraType, Prisma, PrismaClient } from "@prisma/client";
import type { ApplicationRepository } from "../applications/applications.repository.js";
import type { DatabaseRepository } from "../databases/databases.repository.js";
import type { ServerRepository } from "../servers/servers.repository.js";
import type { ServiceRepository } from "../services/services.repository.js";

type Ref = { id: string; name: string };

/** O diagrama é de um serviço ou de uma aplicação. */
export type InfrastructureScope = { kind: "service" | "application"; id: string };

/** Banco de dados ativo do serviço (ou da aplicação), com o servidor onde está e as bases hospedadas. */
export interface InfrastructureDatabase {
  id: string;
  name: string;
  /** Banco de dados de backup. */
  isBackup: boolean;
  dbms: Ref & { logoId: string | null };
  currentDbmsVersion: string | null;
  server: Ref & {
    ipAddress: string;
    infraType: InfraType;
    environment: Ref & { color: string };
    operatingSystem: Ref & { version: string; logoId: string | null };
  };
  /** Todas as bases hospedadas (serviço) ou só as associadas à aplicação. */
  hostedDatabases: Ref[];
}

/** Só leitura: o diagrama não altera dados (por isso não há auditoria). */
export interface InfrastructureRepository {
  /** Serviço ou aplicação (id e nome). */
  findScope(scope: InfrastructureScope): Promise<Ref | null>;
  /**
   * Serviço: bancos de dados ativos associados ao serviço.
   * Aplicação: bancos de dados ativos com alguma base hospedada associada à aplicação.
   */
  databasesFor(scope: InfrastructureScope): Promise<InfrastructureDatabase[]>;
}

const named = { select: { id: true, name: true } } as const;

export class PrismaInfrastructureRepository implements InfrastructureRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findScope({ kind, id }: InfrastructureScope) {
    const select = { id: true, name: true } as const;
    return kind === "service"
      ? this.prisma.service.findUnique({ where: { id }, select })
      : this.prisma.application.findUnique({ where: { id }, select });
  }

  async databasesFor({ kind, id }: InfrastructureScope) {
    const linked: Prisma.HostedDatabaseWhereInput = { applications: { some: { applicationId: id } } };
    const rows = await this.prisma.database.findMany({
      where:
        kind === "service"
          ? { active: true, services: { some: { serviceId: id } } }
          : { active: true, hostedDatabases: { some: linked } },
      select: {
        id: true,
        name: true,
        isBackup: true,
        dbms: { select: { id: true, name: true, logoId: true } },
        dbmsVersions: { where: { isCurrent: true }, select: { version: true }, take: 1 },
        server: {
          select: {
            id: true,
            name: true,
            ipAddress: true,
            infraType: true,
            environment: { select: { id: true, name: true, color: true } },
            operatingSystem: { select: { id: true, name: true, version: true, logoId: true } },
          },
        },
        hostedDatabases: { ...named, ...(kind === "application" && { where: linked }), orderBy: { name: "asc" } },
      },
    });
    return rows.map(({ dbmsVersions, ...row }) => ({ ...row, currentDbmsVersion: dbmsVersions[0]?.version ?? null }));
  }
}

const ALL = { limit: Number.MAX_SAFE_INTEGER, offset: 0, order: "asc" as const, active: true };

/** Versão em memória (testes): lê dos repositórios em memória dos outros módulos. */
export class InMemoryInfrastructureRepository implements InfrastructureRepository {
  constructor(
    private readonly deps: {
      databases: DatabaseRepository;
      servers: ServerRepository;
      services: ServiceRepository;
      applications: ApplicationRepository;
    },
  ) {}

  async findScope({ kind, id }: InfrastructureScope) {
    const found = kind === "service" ? await this.deps.services.findById(id) : await this.deps.applications.findById(id);
    return found ? { id: found.id, name: found.name } : null;
  }

  async databasesFor({ kind, id }: InfrastructureScope) {
    const { data } = await this.deps.databases.list(kind === "service" ? { ...ALL, serviceId: id } : ALL);
    const result: InfrastructureDatabase[] = [];
    for (const database of data) {
      const server = await this.deps.servers.findById(database.serverId);
      if (!server) continue;
      const hosted = (await this.deps.databases.hostedDatabases(database.id)).filter(
        (entry) => kind === "service" || entry.applications.some((application) => application.id === id),
      );
      if (kind === "application" && hosted.length === 0) continue;
      result.push({
        id: database.id,
        name: database.name,
        isBackup: database.isBackup,
        dbms: database.dbms,
        currentDbmsVersion: database.currentDbmsVersion,
        server: {
          id: server.id,
          name: server.name,
          ipAddress: server.ipAddress,
          infraType: server.infraType,
          environment: server.environment,
          operatingSystem: server.operatingSystem,
        },
        hostedDatabases: hosted
          .map(({ id: hostedId, name }) => ({ id: hostedId, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      });
    }
    return result;
  }
}
