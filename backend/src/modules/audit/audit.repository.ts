import type { Prisma, PrismaClient } from "@prisma/client";
import type { ModuleKey } from "../../shared/modules.js";

export type AuditAction = "CREATE" | "UPDATE" | "DELETE" | "LOGIN";

export interface AuditEntryInput {
  userId: string | null;
  userName: string;
  module: ModuleKey | "auth";
  action: AuditAction;
  entityId?: string | null;
  entityLabel?: string | null;
  before?: unknown;
  after?: unknown;
}

export interface AuditEntry extends AuditEntryInput {
  id: string;
  occurredAt: Date;
}

export interface AuditRepository {
  record(entry: AuditEntryInput): Promise<void>;
}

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
}

export class InMemoryAuditRepository implements AuditRepository {
  public entries: AuditEntry[] = [];

  async record(entry: AuditEntryInput) {
    this.entries.push({ id: String(this.entries.length + 1), occurredAt: new Date(), ...entry });
  }
}
