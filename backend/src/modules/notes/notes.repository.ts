import type { PrismaClient } from "@prisma/client";

/** Nota de um utilizador sobre um banco de dados (separador "Notas"). */
export interface Note {
  id: string;
  databaseId: string;
  database: { id: string; name: string };
  content: string;
  createdAt: Date;
  /** null enquanto a nota não for editada. */
  editedAt: Date | null;
  createdBy: { id: string; name: string; photoId: string | null } | null;
}

export interface NoteRepository {
  /** Notas do banco de dados, da mais recente para a mais antiga. */
  list(databaseId: string): Promise<Note[]>;
  find(databaseId: string, id: string): Promise<Note | null>;
  create(databaseId: string, content: string, userId: string): Promise<Note>;
  update(id: string, content: string, editedAt: Date): Promise<Note>;
  delete(id: string): Promise<void>;
  /** Notas (de qualquer banco de dados) criadas depois da última consulta do utilizador ao sino. */
  unseen(userId: string, limit: number): Promise<{ data: Note[]; total: number }>;
  /** Marca como vistas as notas criadas até `until`; nunca anda para trás. */
  markSeen(userId: string, until: Date): Promise<void>;
}

const select = {
  id: true,
  databaseId: true,
  database: { select: { id: true, name: true } },
  content: true,
  createdAt: true,
  editedAt: true,
  createdBy: { select: { id: true, name: true, photoId: true } },
} as const;

const newestFirst = [{ createdAt: "desc" }, { id: "desc" }] as const satisfies object[];

export class PrismaNoteRepository implements NoteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(databaseId: string) {
    return this.prisma.databaseNote.findMany({ where: { databaseId }, select, orderBy: [...newestFirst] });
  }

  find(databaseId: string, id: string) {
    return this.prisma.databaseNote.findFirst({ where: { id, databaseId }, select });
  }

  create(databaseId: string, content: string, userId: string) {
    return this.prisma.databaseNote.create({ data: { databaseId, content, createdById: userId }, select });
  }

  update(id: string, content: string, editedAt: Date) {
    return this.prisma.databaseNote.update({ where: { id }, data: { content, editedAt }, select });
  }

  async delete(id: string) {
    await this.prisma.databaseNote.delete({ where: { id } });
  }

  async unseen(userId: string, limit: number) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { notesSeenAt: true } });
    const where = { createdAt: { gt: user.notesSeenAt } };
    const [data, total] = await Promise.all([
      this.prisma.databaseNote.findMany({ where, select, orderBy: [...newestFirst], take: limit }),
      this.prisma.databaseNote.count({ where }),
    ]);
    return { data, total };
  }

  async markSeen(userId: string, until: Date) {
    await this.prisma.user.updateMany({
      where: { id: userId, notesSeenAt: { lt: until } },
      data: { notesSeenAt: until },
    });
  }
}
