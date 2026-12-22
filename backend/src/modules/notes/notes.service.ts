import { Errors } from "../../lib/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { DatabaseService } from "../databases/databases.service.js";
import type { Note, NoteRepository } from "./notes.repository.js";

const MODULE = "databases";

/** Notas novas que o sino mostra de cada vez (o total conta todas). */
export const MAX_NOTIFICATIONS = 50;

/**
 * Notas dos bancos de dados e as respetivas notificações (sino da barra superior).
 * Quem vê bancos de dados pode ler e adicionar notas; editar ou eliminar só o dono da nota ou um Administrador.
 */
export class NoteService {
  constructor(
    private readonly repository: NoteRepository,
    private readonly databases: DatabaseService,
    private readonly audit: AuditService,
    private readonly now: () => Date,
  ) {}

  async list(actor: Actor, databaseId: string) {
    await this.databases.get(databaseId);
    return (await this.repository.list(databaseId)).map((note) => toView(actor, note));
  }

  async create(actor: Actor, databaseId: string, content: string) {
    await this.databases.get(databaseId);
    const note = await this.repository.create(databaseId, content, actor.userId);
    await this.audit.created(actor, MODULE, note, auditLabel(note));
    return toView(actor, note);
  }

  async update(actor: Actor, databaseId: string, id: string, content: string) {
    const before = await this.findManageable(actor, databaseId, id);
    if (before.content === content) return toView(actor, before);
    const note = await this.repository.update(id, content, this.now());
    await this.audit.updated(actor, MODULE, before, note, auditLabel(note));
    return toView(actor, note);
  }

  async remove(actor: Actor, databaseId: string, id: string) {
    const note = await this.findManageable(actor, databaseId, id);
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, note, auditLabel(note));
  }

  notifications(actor: Actor) {
    return this.repository.unseen(actor.userId, MAX_NOTIFICATIONS);
  }

  /** Limpa as notificações até à nota mais recente que o utilizador viu. Sem auditoria (é estado da interface). */
  async markSeen(actor: Actor, until: Date) {
    const now = this.now();
    // Uma data futura esconderia notas que ainda não existem
    await this.repository.markSeen(actor.userId, until > now ? now : until);
  }

  private async findManageable(actor: Actor, databaseId: string, id: string) {
    const note = await this.repository.find(databaseId, id);
    if (!note) throw Errors.notFound("NOTE_NOT_FOUND");
    if (!canManage(actor, note)) throw Errors.forbidden("NOTE_NOT_OWNER");
    return note;
  }
}

const canManage = (actor: Actor, note: Note) => actor.isAdmin || note.createdBy?.id === actor.userId;

const toView = (actor: Actor, note: Note) => ({ ...note, canManage: canManage(actor, note) });

const auditLabel = (note: Note) => `${note.database.name} · Nota`;
