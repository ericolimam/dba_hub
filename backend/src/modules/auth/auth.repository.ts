import type { PrismaClient } from "@prisma/client";

export interface AuthUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  photoId: string | null;
  active: boolean;
  profile: {
    id: string;
    name: string;
    isSystem: boolean;
    active: boolean;
    permissions: { module: string; canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean }[];
  };
}

export interface AuthRepository {
  findByEmail(email: string): Promise<AuthUserRecord | null>;
  findById(id: string): Promise<AuthUserRecord | null>;
  recordLogin(userId: string, at: Date): Promise<void>;
}

const userSelect = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  photoId: true,
  active: true,
  profile: {
    select: {
      id: true,
      name: true,
      isSystem: true,
      active: true,
      permissions: { select: { module: true, canView: true, canCreate: true, canEdit: true, canDelete: true } },
    },
  },
} as const;

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: userSelect });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id }, select: userSelect });
  }

  async recordLogin(userId: string, at: Date) {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: at } });
  }
}

export class InMemoryAuthRepository implements AuthRepository {
  public logins: { userId: string; at: Date }[] = [];

  constructor(public users: AuthUserRecord[] = []) {}

  async findByEmail(email: string) {
    return this.users.find((user) => user.email === email.toLowerCase()) ?? null;
  }

  async findById(id: string) {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async recordLogin(userId: string, at: Date) {
    this.logins.push({ userId, at });
  }
}
