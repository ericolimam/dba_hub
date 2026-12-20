import type { Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export interface Environment {
  id: string;
  name: string;
  /** #rrggbb em minúsculas */
  color: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const ENVIRONMENT_SORT_FIELDS = ["name", "createdAt", "active"] as const;
export type EnvironmentSort = (typeof ENVIRONMENT_SORT_FIELDS)[number];

export interface EnvironmentInput {
  name: string;
  color: string;
  active: boolean;
}

export interface EnvironmentRepository {
  list(params: ListParams<EnvironmentSort>): Promise<Paginated<Environment>>;
  /** Todos os ambientes (id, nome, cor, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Environment | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Environment | null>;
  create(data: EnvironmentInput, createdById: string): Promise<Environment>;
  update(id: string, data: Partial<EnvironmentInput>): Promise<Environment>;
  delete(id: string): Promise<void>;
  /** Servidores no ambiente. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  color: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaEnvironmentRepository implements EnvironmentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ListParams<EnvironmentSort>) {
    const where: Prisma.EnvironmentWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.q && { name: { contains: params.q, mode: "insensitive" } }),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.environment.count({ where }),
      this.prisma.environment.findMany({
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
    return this.prisma.environment.findMany({
      select: { id: true, name: true, color: true, active: true },
      orderBy: { name: "asc" },
    });
  }

  findById(id: string) {
    return this.prisma.environment.findUnique({ where: { id }, select });
  }

  findByName(name: string) {
    return this.prisma.environment.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
  }

  create(data: EnvironmentInput, createdById: string) {
    return this.prisma.environment.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<EnvironmentInput>) {
    return this.prisma.environment.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.environment.delete({ where: { id } });
  }

  countDependents(id: string) {
    return this.prisma.server.count({ where: { environmentId: id } });
  }
}
