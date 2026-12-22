import { randomUUID } from "node:crypto";
import type { AuthRepository } from "../auth/auth.repository.js";
import type { DatabaseRepository } from "../databases/databases.repository.js";
import type { Note, NoteRepository } from "./notes.repository.js";

type StoredNote = Pick<Note, "id" | "databaseId" | "content" | "createdAt" | "editedAt"> & { userId: string };

/** Versão em memória (testes). */
export class InMemoryNoteRepository implements NoteRepository {
  private items: StoredNote[] = [];
  private readonly seenAt = new Map<string, Date>();
  /** Cada nota é criada 1 ms depois da anterior, para a ordem ser sempre a mesma. */
  private clock = Date.parse("2026-12-18T09:00:00Z");

  constructor(private readonly deps: { users: AuthRepository; databases: DatabaseRepository }) {}

  /** Como o ON DELETE CASCADE: as notas de um banco de dados eliminado deixam de existir. */
  private async hydrate(items: StoredNote[]): Promise<Note[]> {
    const notes: Note[] = [];
    for (const { userId, ...item } of items) {
      const database = await this.deps.databases.findById(item.databaseId);
      if (!database) continue;
      const user = await this.deps.users.findById(userId);
      notes.push({
        ...item,
        database: { id: database.id, name: database.name },
        createdBy: user && { id: user.id, name: user.name, photoId: user.photoId },
      });
    }
    return notes.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  list(databaseId: string) {
    return this.hydrate(this.items.filter((item) => item.databaseId === databaseId));
  }

  async find(databaseId: string, id: string) {
    return (await this.hydrate(this.items.filter((item) => item.id === id && item.databaseId === databaseId)))[0] ?? null;
  }

  async create(databaseId: string, content: string, userId: string) {
    this.clock += 1;
    const item = { id: randomUUID(), databaseId, content, createdAt: new Date(this.clock), editedAt: null, userId };
    this.items.push(item);
    return (await this.hydrate([item]))[0]!;
  }

  async update(id: string, content: string, editedAt: Date) {
    const item = this.items.find((candidate) => candidate.id === id)!;
    Object.assign(item, { content, editedAt });
    return (await this.hydrate([item]))[0]!;
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async unseen(userId: string, limit: number) {
    const seenAt = this.seenAt.get(userId) ?? new Date(0);
    const notes = await this.hydrate(this.items.filter((item) => item.createdAt > seenAt));
    return { data: notes.slice(0, limit), total: notes.length };
  }

  async markSeen(userId: string, until: Date) {
    if (until > (this.seenAt.get(userId) ?? new Date(0))) this.seenAt.set(userId, until);
  }
}
