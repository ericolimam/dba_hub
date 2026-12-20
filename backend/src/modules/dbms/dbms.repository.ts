import type { Prisma, PrismaClient } from "@prisma/client";
import type { CatalogOption } from "../../lib/options.js";
import type { ListParams, Paginated } from "../../lib/pagination.js";

/** SGBD (ex.: PostgreSQL, SQL Server). O fornecedor é opcional. */
export interface Dbms {
  id: string;
  name: string;
  vendorId: string | null;
  vendor: { id: string; name: string; logoId: string | null } | null;
  logoId: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const DBMS_SORT_FIELDS = ["name", "vendor", "createdAt", "active"] as const;
export type DbmsSort = (typeof DBMS_SORT_FIELDS)[number];

export interface DbmsListParams extends ListParams<DbmsSort> {
  vendorId?: string;
}

export interface DbmsInput {
  name: string;
  vendorId: string | null;
  logoId: string | null;
  active: boolean;
}

export interface DbmsRepository {
  list(params: DbmsListParams): Promise<Paginated<Dbms>>;
  /** Todos os SGBD (id, nome, logótipo, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Dbms | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Dbms | null>;
  create(data: DbmsInput, createdById: string): Promise<Dbms>;
  update(id: string, data: Partial<DbmsInput>): Promise<Dbms>;
  delete(id: string): Promise<void>;
  /** Bancos de dados no SGBD. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  vendorId: true,
  vendor: { select: { id: true, name: true, logoId: true } },
  logoId: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaDbmsRepository implements DbmsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: DbmsListParams) {
    const where: Prisma.DbmsWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.vendorId && { vendorId: params.vendorId }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { vendor: { name: { contains: params.q, mode: "insensitive" } } },
        ],
      }),
    };
    const sort = params.sort ?? "name";
    const orderBy: Prisma.DbmsOrderByWithRelationInput =
      sort === "vendor" ? { vendor: { name: params.order } } : { [sort]: params.order };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.dbms.count({ where }),
      this.prisma.dbms.findMany({ where, select, orderBy: [orderBy, { id: "asc" }], take: params.limit, skip: params.offset }),
    ]);
    return { data, total };
  }

  options() {
    return this.prisma.dbms.findMany({
      select: { id: true, name: true, logoId: true, active: true },
      orderBy: { name: "asc" },
    });
  }

  findById(id: string) {
    return this.prisma.dbms.findUnique({ where: { id }, select });
  }

  findByName(name: string) {
    return this.prisma.dbms.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
  }

  create(data: DbmsInput, createdById: string) {
    return this.prisma.dbms.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<DbmsInput>) {
    return this.prisma.dbms.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.dbms.delete({ where: { id } });
  }

  countDependents(id: string) {
    return this.prisma.database.count({ where: { dbmsId: id } });
  }
}
