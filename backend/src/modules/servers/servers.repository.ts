import type { InfraType, Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export const INFRA_TYPES = ["CLOUD", "ON_PREM"] as const satisfies readonly InfraType[];

export interface Server {
  id: string;
  name: string;
  ipAddress: string;
  environmentId: string;
  environment: { id: string; name: string; color: string };
  operatingSystemId: string;
  operatingSystem: { id: string; name: string; version: string; logoId: string | null };
  /** Número de CPUs (soquetes). */
  cpuCount: number;
  coresPerSocket: number;
  infraType: InfraType;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
  /** Bancos de dados alojados (só leitura). */
  databaseCount: number;
}

export const SERVER_SORT_FIELDS = [
  "name",
  "ipAddress",
  "environment",
  "operatingSystem",
  "cpuCount",
  "coresPerSocket",
  "infraType",
  "createdAt",
  "active",
] as const;
export type ServerSort = (typeof SERVER_SORT_FIELDS)[number];

export interface ServerListParams extends ListParams<ServerSort> {
  environmentId?: string;
  operatingSystemId?: string;
  infraType?: InfraType;
}

export interface ServerInput {
  name: string;
  ipAddress: string;
  environmentId: string;
  operatingSystemId: string;
  cpuCount: number;
  coresPerSocket: number;
  infraType: InfraType;
  active: boolean;
}

export interface ServerRepository {
  list(params: ServerListParams): Promise<Paginated<Server>>;
  /** Todos os servidores (id, nome, IP, ambiente, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Server | null>;
  /** Mesmo nome, sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Server | null>;
  create(data: ServerInput, createdById: string): Promise<Server>;
  update(id: string, data: Partial<ServerInput>): Promise<Server>;
  delete(id: string): Promise<void>;
}

const select = {
  id: true,
  name: true,
  ipAddress: true,
  environmentId: true,
  environment: { select: { id: true, name: true, color: true } },
  operatingSystemId: true,
  operatingSystem: { select: { id: true, name: true, version: true, logoId: true } },
  cpuCount: true,
  coresPerSocket: true,
  infraType: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
  _count: { select: { databases: true } },
} as const;

type Row = Prisma.ServerGetPayload<{ select: typeof select }>;

function toServer({ _count, ...row }: Row): Server {
  return { ...row, databaseCount: _count.databases };
}

export class PrismaServerRepository implements ServerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ServerListParams) {
    const where: Prisma.ServerWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.environmentId && { environmentId: params.environmentId }),
      ...(params.operatingSystemId && { operatingSystemId: params.operatingSystemId }),
      ...(params.infraType && { infraType: params.infraType }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { ipAddress: { contains: params.q, mode: "insensitive" } },
          { environment: { name: { contains: params.q, mode: "insensitive" } } },
          { operatingSystem: { name: { contains: params.q, mode: "insensitive" } } },
        ],
      }),
    };
    const sort = params.sort ?? "name";
    const orderBy: Prisma.ServerOrderByWithRelationInput[] =
      sort === "environment"
        ? [{ environment: { name: params.order } }]
        : sort === "operatingSystem"
          ? [{ operatingSystem: { name: params.order } }, { operatingSystem: { version: params.order } }]
          : [{ [sort]: params.order }];
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.server.count({ where }),
      this.prisma.server.findMany({
        where,
        select,
        orderBy: [...orderBy, { name: "asc" }, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data: rows.map(toServer), total };
  }

  async options() {
    const rows = await this.prisma.server.findMany({
      select: { id: true, name: true, ipAddress: true, active: true, environment: { select: { name: true, color: true } } },
      orderBy: { name: "asc" },
    });
    return rows;
  }

  async findById(id: string) {
    const row = await this.prisma.server.findUnique({ where: { id }, select });
    return row ? toServer(row) : null;
  }

  async findByName(name: string) {
    const row = await this.prisma.server.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
    return row ? toServer(row) : null;
  }

  async create(data: ServerInput, createdById: string) {
    return toServer(await this.prisma.server.create({ data: { ...data, createdById }, select }));
  }

  async update(id: string, data: Partial<ServerInput>) {
    return toServer(await this.prisma.server.update({ where: { id }, data, select }));
  }

  async delete(id: string) {
    await this.prisma.server.delete({ where: { id } });
  }
}
