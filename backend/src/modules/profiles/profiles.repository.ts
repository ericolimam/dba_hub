import type { Prisma, PrismaClient } from "@prisma/client";
import type { ListParams, Paginated } from "../../lib/pagination.js";
import { normalizeMatrix, type ModulePermission } from "../../shared/modules.js";

export interface Profile {
  id: string;
  name: string;
  description: string | null;
  /** Perfil do sistema (Administrador): acesso total, não pode ser alterado nem eliminado. */
  isSystem: boolean;
  /** Uma linha por módulo, pela ordem de MODULES. */
  permissions: ModulePermission[];
  userCount: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export interface ProfileOption {
  id: string;
  name: string;
  active: boolean;
}

export const PROFILE_SORT_FIELDS = ["name", "createdAt", "active"] as const;
export type ProfileSort = (typeof PROFILE_SORT_FIELDS)[number];

export interface ProfileInput {
  name: string;
  description: string | null;
  permissions: ModulePermission[];
  active: boolean;
}

export interface ProfileRepository {
  list(params: ListParams<ProfileSort>): Promise<Paginated<Profile>>;
  /** Todos os perfis (id, nome, estado), para selects. */
  options(): Promise<ProfileOption[]>;
  findById(id: string): Promise<Profile | null>;
  /** Comparação sem distinção de maiúsculas/minúsculas. */
  findByName(name: string): Promise<Profile | null>;
  create(data: ProfileInput, createdById: string): Promise<Profile>;
  update(id: string, data: Partial<ProfileInput>): Promise<Profile>;
  delete(id: string): Promise<void>;
}

const select = {
  id: true,
  name: true,
  description: true,
  isSystem: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
  permissions: { select: { module: true, canView: true, canCreate: true, canEdit: true, canDelete: true } },
  _count: { select: { users: true } },
} as const;

type Row = Prisma.ProfileGetPayload<{ select: typeof select }>;

function toProfile({ _count, permissions, ...row }: Row): Profile {
  return { ...row, permissions: normalizeMatrix(permissions), userCount: _count.users };
}

export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: ListParams<ProfileSort>) {
    const where: Prisma.ProfileWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { description: { contains: params.q, mode: "insensitive" } },
        ],
      }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.profile.count({ where }),
      this.prisma.profile.findMany({
        where,
        select,
        orderBy: [{ [params.sort ?? "name"]: params.order }, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data: rows.map(toProfile), total };
  }

  options() {
    return this.prisma.profile.findMany({ select: { id: true, name: true, active: true }, orderBy: { name: "asc" } });
  }

  async findById(id: string) {
    const row = await this.prisma.profile.findUnique({ where: { id }, select });
    return row ? toProfile(row) : null;
  }

  async findByName(name: string) {
    const row = await this.prisma.profile.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select });
    return row ? toProfile(row) : null;
  }

  async create({ permissions, ...data }: ProfileInput, createdById: string) {
    const row = await this.prisma.profile.create({
      data: { ...data, createdById, permissions: { createMany: { data: permissions } } },
      select,
    });
    return toProfile(row);
  }

  async update(id: string, { permissions, ...data }: Partial<ProfileInput>) {
    // A matriz é substituída por inteiro (uma linha por módulo).
    const row = await this.prisma.profile.update({
      where: { id },
      data: { ...data, ...(permissions && { permissions: { deleteMany: {}, createMany: { data: permissions } } }) },
      select,
    });
    return toProfile(row);
  }

  async delete(id: string) {
    await this.prisma.profile.delete({ where: { id } });
  }
}
