import type { Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export interface Application {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const APPLICATION_SORT_FIELDS = ["name", "description", "createdAt", "active"] as const;
export type ApplicationSort = (typeof APPLICATION_SORT_FIELDS)[number];

export interface ApplicationInput {
  name: string;
  description: string | null;
  active: boolean;
}

export interface ApplicationRepository {
  list(params: ListParams<ApplicationSort>): Promise<Paginated<Application>>;
  /** Todas as aplicações (id, nome, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Application | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Application | null>;
  create(data: ApplicationInput, createdById: string): Promise<Application>;
  update(id: string, data: Partial<ApplicationInput>): Promise<Application>;
  delete(id: string): Promise<void>;
  /** Bases de dados hospedadas associadas à aplicação. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  description: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaApplicationRepository implements ApplicationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ListParams<ApplicationSort>) {
    const where: Prisma.ApplicationWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { description: { contains: params.q, mode: "insensitive" } },
        ],
      }),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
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
    return this.prisma.application.findMany({
      select: { id: true, name: true, active: true },
      orderBy: { name: "asc" },
    });
  }

  findById(id: string) {
    return this.prisma.application.findUnique({ where: { id }, select });
  }

  findByName(name: string) {
    return this.prisma.application.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
  }

  create(data: ApplicationInput, createdById: string) {
    return this.prisma.application.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<ApplicationInput>) {
    return this.prisma.application.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.application.delete({ where: { id } });
  }

  countDependents(id: string) {
    return this.prisma.hostedDatabaseApplication.count({ where: { applicationId: id } });
  }
}
