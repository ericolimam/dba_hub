import type { Prisma, PrismaClient } from "@prisma/client";
import type { ListParams, Paginated } from "../../lib/pagination.js";
import type { ModuleKey } from "../../shared/modules.js";

export const AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE", "LOGIN"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Módulos que aparecem na auditoria: os de MODULES e "auth" (logins). */
export type AuditModule = ModuleKey | "auth";

export interface AuditEntryInput {
  userId: string | null;
  userName: string;
  module: AuditModule;
  action: AuditAction;
  entityId?: string | null;
  entityLabel?: string | null;
  before?: unknown;
  after?: unknown;
}

export interface AuditEntry {
  id: string;
  occurredAt: Date;
  userId: string | null;
  userName: string;
  module: string;
  action: AuditAction;
  entityId: string | null;
  entityLabel: string | null;
  before: unknown;
  after: unknown;
}

export const AUDIT_SORT_FIELDS = ["occurredAt", "userName", "module", "action", "entityLabel"] as const;
export type AuditSort = (typeof AUDIT_SORT_FIELDS)[number];

/** `active` não se aplica à auditoria (é ignorado). */
export interface AuditListParams extends ListParams<AuditSort> {
  module?: string;
  action?: AuditAction;
  userId?: string;
  /** Só registos a partir desta data (inclusive) */
  from?: Date;
  /** Só registos antes desta data (exclusive) */
  to?: Date;
}

export interface AuditRepository {
  record(entry: AuditEntryInput): Promise<void>;
  list(params: AuditListParams): Promise<Paginated<AuditEntry>>;
  /** Utilizadores com registos (para o filtro), pelo nome mais recente. */
  users(): Promise<{ id: string; name: string }[]>;
}

const select = {
  id: true,
  occurredAt: true,
  userId: true,
  userName: true,
  module: true,
  action: true,
  entityId: true,
  entityLabel: true,
  before: true,
  after: true,
} as const;

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async record({ before, after, ...entry }: AuditEntryInput) {
    await this.prisma.auditLog.create({
      data: {
        ...entry,
        before: before === undefined || before === null ? undefined : (before as Prisma.InputJsonValue),
        after: after === undefined || after === null ? undefined : (after as Prisma.InputJsonValue),
      },
    });
  }

  async list(params: AuditListParams) {
    const where: Prisma.AuditLogWhereInput = {
      ...(params.module && { module: params.module }),
      ...(params.action && { action: params.action }),
      ...(params.userId && { userId: params.userId }),
      ...((params.from || params.to) && {
        occurredAt: { ...(params.from && { gte: params.from }), ...(params.to && { lt: params.to }) },
      }),
      ...(params.q && {
        OR: [
          { entityLabel: { contains: params.q, mode: "insensitive" } },
          { userName: { contains: params.q, mode: "insensitive" } },
        ],
      }),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        select,
        orderBy: [{ [params.sort ?? "occurredAt"]: params.order }, { id: "asc" }],
        take: params.limit,
        skip: params.offset,
      }),
    ]);
    return { data, total };
  }

  async users() {
    const rows = await this.prisma.auditLog.findMany({
      where: { userId: { not: null } },
      distinct: ["userId"],
      orderBy: [{ userId: "asc" }, { occurredAt: "desc" }],
      select: { userId: true, userName: true },
    });
    return rows
      .map((row) => ({ id: row.userId as string, name: row.userName }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

export class InMemoryAuditRepository implements AuditRepository {
  public entries: AuditEntry[] = [];

  async record(entry: AuditEntryInput) {
    this.entries.push({
      id: String(this.entries.length + 1),
      occurredAt: new Date(),
      entityId: null,
      entityLabel: null,
      before: null,
      after: null,
      ...entry,
    });
  }

  async list(params: AuditListParams) {
    const q = params.q?.toLowerCase();
    const sort = params.sort ?? "occurredAt";
    const direction = params.order === "desc" ? -1 : 1;
    const filtered = this.entries
      .filter((entry) => !params.module || entry.module === params.module)
      .filter((entry) => !params.action || entry.action === params.action)
      .filter((entry) => !params.userId || entry.userId === params.userId)
      .filter((entry) => !params.from || entry.occurredAt >= params.from)
      .filter((entry) => !params.to || entry.occurredAt < params.to)
      .filter((entry) => !q || [entry.entityLabel ?? "", entry.userName].some((text) => text.toLowerCase().includes(q)))
      .sort((a, b) => {
        const x = a[sort] ?? "";
        const y = b[sort] ?? "";
        return (x < y ? -1 : x > y ? 1 : Number(a.id) - Number(b.id)) * direction;
      });
    return { data: filtered.slice(params.offset, params.offset + params.limit), total: filtered.length };
  }

  async users() {
    const byId = new Map<string, string>();
    for (const entry of this.entries) if (entry.userId) byId.set(entry.userId, entry.userName);
    return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }
}
