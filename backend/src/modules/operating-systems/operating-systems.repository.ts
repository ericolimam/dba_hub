import type { Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export interface OperatingSystem {
  id: string;
  name: string;
  version: string;
  vendorId: string;
  vendor: { id: string; name: string; logoId: string | null };
  logoId: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const OPERATING_SYSTEM_SORT_FIELDS = ["name", "version", "vendor", "createdAt", "active"] as const;
export type OperatingSystemSort = (typeof OPERATING_SYSTEM_SORT_FIELDS)[number];

export interface OperatingSystemListParams extends ListParams<OperatingSystemSort> {
  vendorId?: string;
}

export interface OperatingSystemInput {
  name: string;
  version: string;
  vendorId: string;
  logoId: string | null;
  active: boolean;
}

export interface OperatingSystemRepository {
  list(params: OperatingSystemListParams): Promise<Paginated<OperatingSystem>>;
  /** Todos os SO (id, nome, versão, logótipo, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<OperatingSystem | null>;
  /** Mesmo nome e versão, sem distinção de maiúsculas/minúsculas. */
  findByNameAndVersion(name: string, version: string): Promise<OperatingSystem | null>;
  create(data: OperatingSystemInput, createdById: string): Promise<OperatingSystem>;
  update(id: string, data: Partial<OperatingSystemInput>): Promise<OperatingSystem>;
  delete(id: string): Promise<void>;
  /** Servidores e históricos de bancos de dados que referem o SO. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  version: true,
  vendorId: true,
  vendor: { select: { id: true, name: true, logoId: true } },
  logoId: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaOperatingSystemRepository implements OperatingSystemRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: OperatingSystemListParams) {
    const where: Prisma.OperatingSystemWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.vendorId && { vendorId: params.vendorId }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { version: { contains: params.q, mode: "insensitive" } },
          { vendor: { name: { contains: params.q, mode: "insensitive" } } },
        ],
      }),
    };
    const sort = params.sort ?? "name";
    const orderBy: Prisma.OperatingSystemOrderByWithRelationInput[] =
      sort === "vendor" ? [{ vendor: { name: params.order } }] : [{ [sort]: params.order }];
    // Mesmo nome: versões por ordem
    if (sort === "name") orderBy.push({ version: params.order });
    const [total, data] = await this.prisma.$transaction([
      this.prisma.operatingSystem.count({ where }),
      this.prisma.operatingSystem.findMany({
        where,
        select,
        orderBy: [...orderBy, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data, total };
  }

  options() {
    return this.prisma.operatingSystem.findMany({
      select: { id: true, name: true, version: true, logoId: true, active: true },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });
  }

  findById(id: string) {
    return this.prisma.operatingSystem.findUnique({ where: { id }, select });
  }

  findByNameAndVersion(name: string, version: string) {
    return this.prisma.operatingSystem.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, version: { equals: version, mode: "insensitive" } },
      select,
    });
  }

  create(data: OperatingSystemInput, createdById: string) {
    return this.prisma.operatingSystem.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<OperatingSystemInput>) {
    return this.prisma.operatingSystem.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.operatingSystem.delete({ where: { id } });
  }

  async countDependents(id: string) {
    const [servers, versions] = await this.prisma.$transaction([
      this.prisma.server.count({ where: { operatingSystemId: id } }),
      this.prisma.databaseOsVersion.count({ where: { operatingSystemId: id } }),
    ]);
    return servers + versions;
  }
}
