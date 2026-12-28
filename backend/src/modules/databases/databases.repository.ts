import type { Prisma, PrismaClient } from "@prisma/client";
import type { ListParams, Paginated } from "../../lib/pagination.js";

type Ref = { id: string; name: string };
type OperatingSystemRef = { id: string; name: string; version: string; logoId: string | null };

export interface Database {
  id: string;
  name: string;
  serverId: string;
  server: { id: string; name: string; ipAddress: string };
  /** Herdado do servidor (não é guardado no banco de dados). */
  environment: { id: string; name: string; color: string };
  dbmsId: string;
  dbms: { id: string; name: string; logoId: string | null };
  description: string | null;
  /** Banco de dados de backup. */
  isBackup: boolean;
  /** Réplica de outro banco de dados. */
  isReplica: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Ref | null;
  /** Versão do SGBD marcada como atual no histórico. */
  currentDbmsVersion: string | null;
  /** SO marcado como atual no histórico. */
  currentOperatingSystem: OperatingSystemRef | null;
  services: Ref[];
  /** Bases de dados registadas neste banco de dados (separador "Bases de dados"). */
  hostedDatabaseCount: number;
}

export const DATABASE_SORT_FIELDS = ["name", "server", "environment", "dbms", "isBackup", "isReplica", "createdAt", "active"] as const;
export type DatabaseSort = (typeof DATABASE_SORT_FIELDS)[number];

export interface DatabaseListParams extends ListParams<DatabaseSort> {
  serverId?: string;
  environmentId?: string;
  dbmsId?: string;
  serviceId?: string;
  /** Só bancos de backup (true) ou só os restantes (false). */
  backup?: boolean;
  /** Só réplicas (true) ou só os restantes (false). */
  replica?: boolean;
}

export interface DatabaseInput {
  name: string;
  serverId: string;
  dbmsId: string;
  description: string | null;
  isBackup: boolean;
  isReplica: boolean;
  active: boolean;
}

/** Entrada do histórico de versões do SGBD. */
export interface DbmsVersionEntry {
  id: string;
  databaseId: string;
  version: string;
  appliedAt: Date | null;
  notes: string | null;
  isCurrent: boolean;
  createdAt: Date;
  createdBy: Ref | null;
}

export interface DbmsVersionInput {
  version: string;
  appliedAt: Date | null;
  notes: string | null;
  isCurrent: boolean;
}

/** Entrada do histórico de versões do SO. */
export interface OsVersionEntry {
  id: string;
  databaseId: string;
  operatingSystemId: string;
  operatingSystem: OperatingSystemRef;
  appliedAt: Date | null;
  notes: string | null;
  isCurrent: boolean;
  createdAt: Date;
  createdBy: Ref | null;
}

export interface OsVersionInput {
  operatingSystemId: string;
  appliedAt: Date | null;
  notes: string | null;
  isCurrent: boolean;
}

/** Base de dados existente no banco de dados (instância) do servidor. */
export interface HostedDatabaseEntry {
  id: string;
  databaseId: string;
  name: string;
  notes: string | null;
  /** Aplicações que usam a base de dados (por nome). */
  applications: Ref[];
  createdAt: Date;
  createdBy: Ref | null;
}

export interface HostedDatabaseInput {
  name: string;
  notes: string | null;
  /** Substitui todas as aplicações associadas. */
  applicationIds: string[];
}

/** Serviço associado a um banco de dados. */
export interface DatabaseServiceEntry {
  databaseId: string;
  serviceId: string;
  service: Ref;
  notes: string | null;
  createdAt: Date;
}

export interface DatabaseRepository {
  list(params: DatabaseListParams): Promise<Paginated<Database>>;
  findById(id: string): Promise<Database | null>;
  /** Mesmo nome no mesmo servidor, sem distinção de maiúsculas/minúsculas. */
  findByServerAndName(serverId: string, name: string): Promise<Database | null>;
  create(data: DatabaseInput, createdById: string): Promise<Database>;
  update(id: string, data: Partial<DatabaseInput>): Promise<Database>;
  /** Elimina o banco de dados e as suas sublistas. */
  delete(id: string): Promise<void>;

  // Histórico de versões do SGBD (mais recentes primeiro). Marcar uma como atual desmarca as outras.
  dbmsVersions(databaseId: string): Promise<DbmsVersionEntry[]>;
  findDbmsVersion(databaseId: string, id: string): Promise<DbmsVersionEntry | null>;
  createDbmsVersion(databaseId: string, data: DbmsVersionInput, createdById: string): Promise<DbmsVersionEntry>;
  updateDbmsVersion(databaseId: string, id: string, data: Partial<DbmsVersionInput>): Promise<DbmsVersionEntry>;
  /** Se era a atual, a mais recente das restantes passa a atual. */
  deleteDbmsVersion(databaseId: string, id: string): Promise<void>;

  // Histórico de versões do SO (mesmas regras)
  osVersions(databaseId: string): Promise<OsVersionEntry[]>;
  findOsVersion(databaseId: string, id: string): Promise<OsVersionEntry | null>;
  createOsVersion(databaseId: string, data: OsVersionInput, createdById: string): Promise<OsVersionEntry>;
  updateOsVersion(databaseId: string, id: string, data: Partial<OsVersionInput>): Promise<OsVersionEntry>;
  deleteOsVersion(databaseId: string, id: string): Promise<void>;

  // Bases de dados da instância (por nome)
  hostedDatabases(databaseId: string): Promise<HostedDatabaseEntry[]>;
  /** Bases de dados de vários bancos de dados de uma vez (exportação), por nome. */
  hostedDatabasesOf(databaseIds: string[]): Promise<HostedDatabaseEntry[]>;
  findHostedDatabase(databaseId: string, id: string): Promise<HostedDatabaseEntry | null>;
  /** Mesmo nome no mesmo banco de dados, sem distinção de maiúsculas/minúsculas. */
  findHostedDatabaseByName(databaseId: string, name: string): Promise<HostedDatabaseEntry | null>;
  createHostedDatabase(databaseId: string, data: HostedDatabaseInput, createdById: string): Promise<HostedDatabaseEntry>;
  updateHostedDatabase(id: string, data: Partial<HostedDatabaseInput>): Promise<HostedDatabaseEntry>;
  deleteHostedDatabase(id: string): Promise<void>;

  // Serviços associados
  services(databaseId: string): Promise<DatabaseServiceEntry[]>;
  findService(databaseId: string, serviceId: string): Promise<DatabaseServiceEntry | null>;
  addService(databaseId: string, serviceId: string, notes: string | null): Promise<DatabaseServiceEntry>;
  updateService(databaseId: string, serviceId: string, notes: string | null): Promise<DatabaseServiceEntry>;
  removeService(databaseId: string, serviceId: string): Promise<void>;
}

const operatingSystemSelect = { select: { id: true, name: true, version: true, logoId: true } } as const;
const createdBySelect = { select: { id: true, name: true } } as const;

const select = {
  id: true,
  name: true,
  serverId: true,
  server: {
    select: { id: true, name: true, ipAddress: true, environment: { select: { id: true, name: true, color: true } } },
  },
  dbmsId: true,
  dbms: { select: { id: true, name: true, logoId: true } },
  description: true,
  isBackup: true,
  isReplica: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: createdBySelect,
  dbmsVersions: { where: { isCurrent: true }, select: { version: true }, take: 1 },
  osVersions: { where: { isCurrent: true }, select: { operatingSystem: operatingSystemSelect }, take: 1 },
  services: { select: { service: { select: { id: true, name: true } } }, orderBy: { service: { name: "asc" } } },
  _count: { select: { hostedDatabases: true } },
} as const satisfies Prisma.DatabaseSelect;

type Row = Prisma.DatabaseGetPayload<{ select: typeof select }>;

function toDatabase({ server, dbmsVersions, osVersions, services, _count, ...row }: Row): Database {
  const { environment, ...serverRef } = server;
  return {
    ...row,
    server: serverRef,
    environment,
    currentDbmsVersion: dbmsVersions[0]?.version ?? null,
    currentOperatingSystem: osVersions[0]?.operatingSystem ?? null,
    services: services.map((link) => link.service),
    hostedDatabaseCount: _count.hostedDatabases,
  };
}

const dbmsVersionSelect = {
  id: true,
  databaseId: true,
  version: true,
  appliedAt: true,
  notes: true,
  isCurrent: true,
  createdAt: true,
  createdBy: createdBySelect,
} as const satisfies Prisma.DatabaseDbmsVersionSelect;

const osVersionSelect = {
  id: true,
  databaseId: true,
  operatingSystemId: true,
  operatingSystem: operatingSystemSelect,
  appliedAt: true,
  notes: true,
  isCurrent: true,
  createdAt: true,
  createdBy: createdBySelect,
} as const satisfies Prisma.DatabaseOsVersionSelect;

const hostedDatabaseSelect = {
  id: true,
  databaseId: true,
  name: true,
  notes: true,
  applications: {
    select: { application: { select: { id: true, name: true } } },
    orderBy: { application: { name: "asc" } },
  },
  createdAt: true,
  createdBy: createdBySelect,
} as const satisfies Prisma.HostedDatabaseSelect;

type HostedDatabaseRow = Prisma.HostedDatabaseGetPayload<{ select: typeof hostedDatabaseSelect }>;

function toHostedDatabase({ applications, ...row }: HostedDatabaseRow): HostedDatabaseEntry {
  return { ...row, applications: applications.map((link) => link.application) };
}

/** Escrita das aplicações de uma base de dados (substitui as anteriores). */
function applicationLinks(applicationIds: string[] | undefined, replace: boolean) {
  if (applicationIds === undefined) return undefined;
  return {
    ...(replace && { deleteMany: {} }),
    create: applicationIds.map((applicationId) => ({ applicationId })),
  };
}

const serviceSelect = {
  databaseId: true,
  serviceId: true,
  service: { select: { id: true, name: true } },
  notes: true,
  createdAt: true,
} as const satisfies Prisma.DatabaseServiceSelect;

/** Ordem dos históricos: data de aplicação (sem data no fim) e depois a mais recente registada. */
const historyOrder = [{ appliedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }] as const;

export class PrismaDatabaseRepository implements DatabaseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: DatabaseListParams) {
    const where: Prisma.DatabaseWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.serverId && { serverId: params.serverId }),
      ...(params.environmentId && { server: { environmentId: params.environmentId } }),
      ...(params.dbmsId && { dbmsId: params.dbmsId }),
      ...(params.serviceId && { services: { some: { serviceId: params.serviceId } } }),
      ...(params.backup !== undefined && { isBackup: params.backup }),
      ...(params.replica !== undefined && { isReplica: params.replica }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { description: { contains: params.q, mode: "insensitive" } },
          { server: { name: { contains: params.q, mode: "insensitive" } } },
          { server: { ipAddress: { contains: params.q, mode: "insensitive" } } },
          { dbms: { name: { contains: params.q, mode: "insensitive" } } },
          { hostedDatabases: { some: { name: { contains: params.q, mode: "insensitive" } } } },
        ],
      }),
    };
    const sort = params.sort ?? "name";
    const order = params.order;
    const orderBy: Prisma.DatabaseOrderByWithRelationInput =
      sort === "server"
        ? { server: { name: order } }
        : sort === "environment"
          ? { server: { environment: { name: order } } }
          : sort === "dbms"
            ? { dbms: { name: order } }
            : { [sort]: order };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.database.count({ where }),
      this.prisma.database.findMany({
        where,
        select,
        orderBy: [orderBy, { name: "asc" }, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data: rows.map(toDatabase), total };
  }

  async findById(id: string) {
    const row = await this.prisma.database.findUnique({ where: { id }, select });
    return row ? toDatabase(row) : null;
  }

  async findByServerAndName(serverId: string, name: string) {
    const row = await this.prisma.database.findFirst({
      where: { serverId, name: { equals: name, mode: "insensitive" } },
      select,
    });
    return row ? toDatabase(row) : null;
  }

  async create(data: DatabaseInput, createdById: string) {
    return toDatabase(await this.prisma.database.create({ data: { ...data, createdById }, select }));
  }

  async update(id: string, data: Partial<DatabaseInput>) {
    return toDatabase(await this.prisma.database.update({ where: { id }, data, select }));
  }

  async delete(id: string) {
    await this.prisma.database.delete({ where: { id } });
  }

  // ---- Histórico de versões do SGBD ----

  dbmsVersions(databaseId: string) {
    return this.prisma.databaseDbmsVersion.findMany({
      where: { databaseId },
      select: dbmsVersionSelect,
      orderBy: [...historyOrder],
    });
  }

  findDbmsVersion(databaseId: string, id: string) {
    return this.prisma.databaseDbmsVersion.findFirst({ where: { id, databaseId }, select: dbmsVersionSelect });
  }

  async createDbmsVersion(databaseId: string, data: DbmsVersionInput, createdById: string) {
    return this.prisma.$transaction(async (tx) => {
      if (data.isCurrent) await tx.databaseDbmsVersion.updateMany({ where: { databaseId }, data: { isCurrent: false } });
      return tx.databaseDbmsVersion.create({ data: { ...data, databaseId, createdById }, select: dbmsVersionSelect });
    });
  }

  async updateDbmsVersion(databaseId: string, id: string, data: Partial<DbmsVersionInput>) {
    return this.prisma.$transaction(async (tx) => {
      if (data.isCurrent) {
        await tx.databaseDbmsVersion.updateMany({ where: { databaseId, id: { not: id } }, data: { isCurrent: false } });
      }
      return tx.databaseDbmsVersion.update({ where: { id }, data, select: dbmsVersionSelect });
    });
  }

  async deleteDbmsVersion(databaseId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.databaseDbmsVersion.delete({ where: { id } });
      if (!deleted.isCurrent) return;
      const next = await tx.databaseDbmsVersion.findFirst({ where: { databaseId }, orderBy: [...historyOrder] });
      if (next) await tx.databaseDbmsVersion.update({ where: { id: next.id }, data: { isCurrent: true } });
    });
  }

  // ---- Histórico de versões do SO ----

  osVersions(databaseId: string) {
    return this.prisma.databaseOsVersion.findMany({
      where: { databaseId },
      select: osVersionSelect,
      orderBy: [...historyOrder],
    });
  }

  findOsVersion(databaseId: string, id: string) {
    return this.prisma.databaseOsVersion.findFirst({ where: { id, databaseId }, select: osVersionSelect });
  }

  async createOsVersion(databaseId: string, data: OsVersionInput, createdById: string) {
    return this.prisma.$transaction(async (tx) => {
      if (data.isCurrent) await tx.databaseOsVersion.updateMany({ where: { databaseId }, data: { isCurrent: false } });
      return tx.databaseOsVersion.create({ data: { ...data, databaseId, createdById }, select: osVersionSelect });
    });
  }

  async updateOsVersion(databaseId: string, id: string, data: Partial<OsVersionInput>) {
    return this.prisma.$transaction(async (tx) => {
      if (data.isCurrent) {
        await tx.databaseOsVersion.updateMany({ where: { databaseId, id: { not: id } }, data: { isCurrent: false } });
      }
      return tx.databaseOsVersion.update({ where: { id }, data, select: osVersionSelect });
    });
  }

  async deleteOsVersion(databaseId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.databaseOsVersion.delete({ where: { id } });
      if (!deleted.isCurrent) return;
      const next = await tx.databaseOsVersion.findFirst({ where: { databaseId }, orderBy: [...historyOrder] });
      if (next) await tx.databaseOsVersion.update({ where: { id: next.id }, data: { isCurrent: true } });
    });
  }

  // ---- Bases de dados da instância ----

  async hostedDatabases(databaseId: string) {
    const rows = await this.prisma.hostedDatabase.findMany({
      where: { databaseId },
      select: hostedDatabaseSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return rows.map(toHostedDatabase);
  }

  async hostedDatabasesOf(databaseIds: string[]) {
    if (databaseIds.length === 0) return [];
    const rows = await this.prisma.hostedDatabase.findMany({
      where: { databaseId: { in: databaseIds } },
      select: hostedDatabaseSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return rows.map(toHostedDatabase);
  }

  async findHostedDatabase(databaseId: string, id: string) {
    const row = await this.prisma.hostedDatabase.findFirst({ where: { id, databaseId }, select: hostedDatabaseSelect });
    return row && toHostedDatabase(row);
  }

  async findHostedDatabaseByName(databaseId: string, name: string) {
    const row = await this.prisma.hostedDatabase.findFirst({
      where: { databaseId, name: { equals: name, mode: "insensitive" } },
      select: hostedDatabaseSelect,
    });
    return row && toHostedDatabase(row);
  }

  async createHostedDatabase(databaseId: string, { applicationIds, ...data }: HostedDatabaseInput, createdById: string) {
    const row = await this.prisma.hostedDatabase.create({
      data: { ...data, databaseId, createdById, applications: applicationLinks(applicationIds, false) },
      select: hostedDatabaseSelect,
    });
    return toHostedDatabase(row);
  }

  async updateHostedDatabase(id: string, { applicationIds, ...data }: Partial<HostedDatabaseInput>) {
    const row = await this.prisma.hostedDatabase.update({
      where: { id },
      data: { ...data, applications: applicationLinks(applicationIds, true) },
      select: hostedDatabaseSelect,
    });
    return toHostedDatabase(row);
  }

  async deleteHostedDatabase(id: string) {
    await this.prisma.hostedDatabase.delete({ where: { id } });
  }

  // ---- Serviços associados ----

  services(databaseId: string) {
    return this.prisma.databaseService.findMany({
      where: { databaseId },
      select: serviceSelect,
      orderBy: { service: { name: "asc" } },
    });
  }

  findService(databaseId: string, serviceId: string) {
    return this.prisma.databaseService.findUnique({
      where: { databaseId_serviceId: { databaseId, serviceId } },
      select: serviceSelect,
    });
  }

  addService(databaseId: string, serviceId: string, notes: string | null) {
    return this.prisma.databaseService.create({ data: { databaseId, serviceId, notes }, select: serviceSelect });
  }

  updateService(databaseId: string, serviceId: string, notes: string | null) {
    return this.prisma.databaseService.update({
      where: { databaseId_serviceId: { databaseId, serviceId } },
      data: { notes },
      select: serviceSelect,
    });
  }

  async removeService(databaseId: string, serviceId: string) {
    await this.prisma.databaseService.delete({ where: { databaseId_serviceId: { databaseId, serviceId } } });
  }
}
