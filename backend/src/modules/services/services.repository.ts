import type { Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export interface Service {
  id: string;
  name: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const SERVICE_SORT_FIELDS = ["name", "createdAt", "active"] as const;
export type ServiceSort = (typeof SERVICE_SORT_FIELDS)[number];

export interface ServiceInput {
  name: string;
  active: boolean;
}

export interface ServiceRepository {
  list(params: ListParams<ServiceSort>): Promise<Paginated<Service>>;
  /** Todos os serviços (id, nome, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Service | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Service | null>;
  create(data: ServiceInput, createdById: string): Promise<Service>;
  update(id: string, data: Partial<ServiceInput>): Promise<Service>;
  delete(id: string): Promise<void>;
  /** Bancos de dados com o serviço. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaServiceRepository implements ServiceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ListParams<ServiceSort>) {
    const where: Prisma.ServiceWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.q && { name: { contains: params.q, mode: "insensitive" } }),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.service.count({ where }),
      this.prisma.service.findMany({
        where,
        select,
        orderBy: [{ [params.sort ?? "name"]: params.order }, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data, total };
  }

  options() {
    return this.prisma.service.findMany({
      select: { id: true, name: true, active: true },
      orderBy: { name: "asc" },
    });
  }

  findById(id: string) {
    return this.prisma.service.findUnique({ where: { id }, select });
  }

  findByName(name: string) {
    return this.prisma.service.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
  }

  create(data: ServiceInput, createdById: string) {
    return this.prisma.service.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<ServiceInput>) {
    return this.prisma.service.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.service.delete({ where: { id } });
  }

  countDependents(id: string) {
    return this.prisma.databaseService.count({ where: { serviceId: id } });
  }
}
