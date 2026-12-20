import type { ModuleKey } from "../../shared/modules.js";
import type { Actor } from "../auth/auth.service.js";
import type { AuditListParams, AuditRepository } from "./audit.repository.js";

/** Campos que nunca ficam no registo de auditoria. */
const SENSITIVE_FIELDS = new Set(["passwordHash", "password", "data"]);
/** Campos que mudam sempre e não interessam na comparação antes/depois. */
const NOISE_FIELDS = new Set(["updatedAt"]);

/** Converte um registo num objeto JSON simples (datas em ISO, sem campos sensíveis). */
export function snapshot(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return JSON.parse(
    JSON.stringify(value, (key, field) => (SENSITIVE_FIELDS.has(key) || NOISE_FIELDS.has(key) ? undefined : field)),
  ) as Record<string, unknown>;
}

/** Em alterações, guarda só os campos que mudaram (antes e depois). */
export function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return { before, after };
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changedBefore[key] = before[key];
      changedAfter[key] = after[key];
    }
  }
  return { before: changedBefore, after: changedAfter };
}

/**
 * Registo das ações dos utilizadores. Todos os services chamam-no depois de criar, alterar ou eliminar.
 * Uma alteração sem diferenças (ex.: gravar sem mudar nada) não é registada.
 */
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  list(params: AuditListParams) {
    return this.repository.list(params);
  }

  users() {
    return this.repository.users();
  }

  async created(actor: Actor, module: ModuleKey, entity: { id: string }, label: string) {
    await this.repository.record({
      userId: actor.userId,
      userName: actor.name,
      module,
      action: "CREATE",
      entityId: entity.id,
      entityLabel: label,
      after: snapshot(entity),
    });
  }

  async updated(actor: Actor, module: ModuleKey, before: { id: string }, after: { id: string }, label: string) {
    const changes = diff(snapshot(before), snapshot(after));
    if (changes.after && Object.keys(changes.after).length === 0) return;
    await this.repository.record({
      userId: actor.userId,
      userName: actor.name,
      module,
      action: "UPDATE",
      entityId: after.id,
      entityLabel: label,
      ...changes,
    });
  }

  async deleted(actor: Actor, module: ModuleKey, entity: { id: string }, label: string) {
    await this.repository.record({
      userId: actor.userId,
      userName: actor.name,
      module,
      action: "DELETE",
      entityId: entity.id,
      entityLabel: label,
      before: snapshot(entity),
    });
  }

  /** Alteração de password: regista só que mudou (nunca o valor). */
  async passwordChanged(actor: Actor, module: ModuleKey, entity: { id: string }, label: string) {
    await this.repository.record({
      userId: actor.userId,
      userName: actor.name,
      module,
      action: "UPDATE",
      entityId: entity.id,
      entityLabel: label,
      after: { passwordChanged: true },
    });
  }

  async login(user: { id: string; name: string }) {
    await this.repository.record({ userId: user.id, userName: user.name, module: "auth", action: "LOGIN" });
  }
}
