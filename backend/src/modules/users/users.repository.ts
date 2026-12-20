import type { Prisma, PrismaClient } from "@prisma/client";
import type { ListParams, Paginated } from "../../lib/pagination.js";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  photoId: string | null;
  profileId: string;
  profile: { id: string; name: string; isSystem: boolean };
  lastLoginAt: Date | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { id: string; name: string } | null;
}

export const USER_SORT_FIELDS = ["name", "email", "lastLoginAt", "createdAt", "active"] as const;
export type UserSort = (typeof USER_SORT_FIELDS)[number];

export interface UserListParams extends ListParams<UserSort> {
  profileId?: string;
}

export interface UserInput {
  name: string;
  /** Em minúsculas */
  email: string;
  phone: string | null;
  photoId: string | null;
  profileId: string;
  active: boolean;
}

/** Campos que o próprio utilizador pode alterar em "O meu perfil". */
export type AccountInput = Partial<Pick<UserInput, "name" | "phone" | "photoId">>;

export interface UserRepository {
  list(params: UserListParams): Promise<Paginated<User>>;
  findById(id: string): Promise<User | null>;
  /** Id do utilizador com o e-mail (sem distinção de maiúsculas), se existir. */
  findIdByEmail(email: string): Promise<string | null>;
  create(data: UserInput & { passwordHash: string }, createdById: string): Promise<User>;
  update(id: string, data: Partial<UserInput>): Promise<User>;
  delete(id: string): Promise<void>;
  getPasswordHash(id: string): Promise<string | null>;
  setPasswordHash(id: string, passwordHash: string): Promise<void>;
  /** Registos de auditoria do utilizador: com atividade, só pode ser inativado. */
  countActivity(id: string): Promise<number>;
  /** Utilizadores ativos com o perfil de sistema (Administrador). */
  countActiveAdmins(): Promise<number>;
}

const select = {
  id: true,
  name: true,
  email: true,
  phone: true,
  photoId: true,
  profileId: true,
  profile: { select: { id: true, name: true, isSystem: true } },
  lastLoginAt: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(params: UserListParams) {
    const where: Prisma.UserWhereInput = {
      ...(params.active !== undefined && { active: params.active }),
      ...(params.profileId && { profileId: params.profileId }),
      ...(params.q && {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { email: { contains: params.q, mode: "insensitive" } },
        ],
      }),
    };
    const sort = params.sort ?? "name";
    const [total, data] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select,
        // Sem último acesso (nunca entrou) fica sempre no fim
        orderBy: [
          sort === "lastLoginAt" ? { lastLoginAt: { sort: params.order, nulls: "last" } } : { [sort]: params.order },
          { id: "asc" },
        ],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data, total };
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id }, select });
  }

  async findIdByEmail(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } });
    return user?.id ?? null;
  }

  create(data: UserInput & { passwordHash: string }, createdById: string) {
    return this.prisma.user.create({ data: { ...data, createdById }, select });
  }

  update(id: string, data: Partial<UserInput>) {
    return this.prisma.user.update({ where: { id }, data, select });
  }

  async delete(id: string) {
    await this.prisma.user.delete({ where: { id } });
  }

  async getPasswordHash(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { passwordHash: true } });
    return user?.passwordHash ?? null;
  }

  async setPasswordHash(id: string, passwordHash: string) {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  countActivity(id: string) {
    return this.prisma.auditLog.count({ where: { userId: id } });
  }

  countActiveAdmins() {
    return this.prisma.user.count({ where: { active: true, profile: { isSystem: true } } });
  }
}
