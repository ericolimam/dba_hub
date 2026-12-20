import type { Prisma, PrismaClient } from "@prisma/client";
import type { ListParams, Paginated } from "../../lib/pagination.js";
import type { CatalogOption } from "../../lib/options.js";

export interface Vendor {
  id: string;
  name: string;
  logoId: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Utilizador de cadastro (null nos dados do seed ou se o utilizador foi eliminado) */
  createdBy: { id: string; name: string } | null;
}

export const VENDOR_SORT_FIELDS = ["name", "createdAt", "active"] as const;
export type VendorSort = (typeof VENDOR_SORT_FIELDS)[number];

export interface VendorInput {
  name: string;
  logoId: string | null;
  active: boolean;
}

export interface VendorRepository {
  list(params: ListParams<VendorSort>): Promise<Paginated<Vendor>>;
  /** Todos os fornecedores (id, nome, logótipo, estado), para selects. */
  options(): Promise<CatalogOption[]>;
  findById(id: string): Promise<Vendor | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Vendor | null>;
  create(data: VendorInput, createdById: string): Promise<Vendor>;
  update(id: string, data: Partial<VendorInput>): Promise<Vendor>;
  delete(id: string): Promise<void>;
  /** Sistemas operacionais e SGBDs que referem o fornecedor. */
  countDependents(id: string): Promise<number>;
}

const select = {
  id: true,
  name: true,
  logoId: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

const optionSelect = { id: true, name: true, logoId: true, active: true } as const;

export class PrismaVendorRepository implements VendorRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ListParams<VendorSort>) {
    const where: Prisma.VendorWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.q && { name: { contains: params.q, mode: "insensitive" } }),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.vendor.count({ where }),
      this.prisma.vendor.findMany({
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
    return this.prisma.vendor.findMany({ select: optionSelect, orderBy: { name: "asc" } });
  }

  findById(id: string) {
    return this.prisma.vendor.findUnique({ where: { id }, select });
  }

  findByName(name: string) {
    return this.prisma.vendor.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
  }

  create(data: VendorInput, createdById: string) {
    return this.prisma.vendor.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<VendorInput>) {
    return this.prisma.vendor.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.vendor.delete({ where: { id } });
  }

  async countDependents(id: string) {
    const [operatingSystems, dbms] = await this.prisma.$transaction([
      this.prisma.operatingSystem.count({ where: { vendorId: id } }),
      this.prisma.dbms.count({ where: { vendorId: id } }),
    ]);
    return operatingSystems + dbms;
  }
}
