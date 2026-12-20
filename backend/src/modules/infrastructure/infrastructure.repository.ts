import type { InfraType, PrismaClient } from "@prisma/client";
import type { DatabaseRepository } from "../databases/databases.repository.js";
import type { ServerRepository } from "../servers/servers.repository.js";
import type { ServiceRepository } from "../services/services.repository.js";

type Ref = { id: string; name: string };

/** Banco de dados ativo associado ao serviço, com o servidor onde está e as bases hospedadas. */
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
  hostedDatabases: Ref[];
}

/** Só leitura: o diagrama não altera dados (por isso não há auditoria). */
export interface InfrastructureRepository {
  findService(id: string): Promise<Ref | null>;
  /** Bancos de dados ativos associados ao serviço. */
  databasesForService(serviceId: string): Promise<InfrastructureDatabase[]>;
}

const named = { select: { id: true, name: true } } as const;

export class PrismaInfrastructureRepository implements InfrastructureRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findService(id: string) {
    return this.prisma.service.findUnique({ where: { id }, select: { id: true, name: true } });
  }

  async databasesForService(serviceId: string) {
    const rows = await this.prisma.database.findMany({
      where: { active: true, services: { some: { serviceId } } },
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
        hostedDatabases: { ...named, orderBy: { name: "asc" } },
      },
    });
    return rows.map(({ dbmsVersions, ...row }) => ({ ...row, currentDbmsVersion: dbmsVersions[0]?.version ?? null }));
  }
}

const ALL = { limit: Number.MAX_SAFE_INTEGER, offset: 0, order: "asc" as const, active: true };

/** Versão em memória (testes): lê dos repositórios em memória dos outros módulos. */
export class InMemoryInfrastructureRepository implements InfrastructureRepository {
  constructor(
    private readonly deps: { databases: DatabaseRepository; servers: ServerRepository; services: ServiceRepository },
  ) {}

  async findService(id: string) {
    const service = await this.deps.services.findById(id);
    return service ? { id: service.id, name: service.name } : null;
  }

  async databasesForService(serviceId: string) {
    const { data } = await this.deps.databases.list({ ...ALL, serviceId });
    const result: InfrastructureDatabase[] = [];
    for (const database of data) {
      const server = await this.deps.servers.findById(database.serverId);
      if (!server) continue;
      const hosted = await this.deps.databases.hostedDatabases(database.id);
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
          .map(({ id, name }) => ({ id, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      });
    }
    return result;
  }
}
