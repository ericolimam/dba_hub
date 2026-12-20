import { Errors } from "../../lib/errors.js";
import type { ListParams } from "../../lib/pagination.js";
import { normalizeMatrix } from "../../shared/modules.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { Profile, ProfileInput, ProfileRepository, ProfileSort } from "./profiles.repository.js";

const MODULE = "profiles";

/** Campos que o perfil de sistema (Administrador) não deixa alterar. */
const SYSTEM_LOCKED_FIELDS = ["permissions", "active"] as const;

export class ProfileService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly audit: AuditService,
  ) {}

  list(params: ListParams<ProfileSort>) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const profile = await this.repository.findById(id);
    if (!profile) throw Errors.notFound("PROFILE_NOT_FOUND");
    return profile;
  }

  async create(actor: Actor, input: ProfileInput) {
    await this.assertNameAvailable(input.name);
    const profile = await this.repository.create(
      { ...input, permissions: normalizeMatrix(input.permissions) },
      actor.userId,
    );
    await this.audit.created(actor, MODULE, auditView(profile), profile.name);
    return profile;
  }

  async update(actor: Actor, id: string, input: Partial<ProfileInput>) {
    const before = await this.get(id);
    if (before.isSystem && SYSTEM_LOCKED_FIELDS.some((field) => input[field] !== undefined)) {
      throw Errors.badRequest("PROFILE_SYSTEM_LOCKED");
    }
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);

    const data = input.permissions ? { ...input, permissions: normalizeMatrix(input.permissions) } : input;
    // Quem altera o próprio perfil não pode retirar-se a edição de perfis (ficaria sem forma de a repor).
    if (actor.profileId === id) {
      const keepsEdit = data.permissions?.find((row) => row.module === "profiles")?.canEdit ?? true;
      if (data.active === false || !keepsEdit) throw Errors.badRequest("PROFILE_SELF_LOCKOUT");
    }

    const profile = await this.repository.update(id, data);
    await this.audit.updated(actor, MODULE, auditView(before), auditView(profile), profile.name);
    return profile;
  }

  /** Só elimina perfis sem utilizadores; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const profile = await this.get(id);
    if (profile.isSystem) throw Errors.badRequest("PROFILE_SYSTEM_LOCKED");
    if (profile.userCount > 0) throw Errors.conflict("PROFILE_IN_USE");
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, auditView(profile), profile.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("PROFILE_NAME_TAKEN");
  }
}

/**
 * Registo de auditoria: sem a contagem de utilizadores, e uma chave por módulo com permissões
 * ("permissions.servers": "view,edit"), para que a diferença antes/depois mostre só os módulos alterados.
 */
function auditView({ userCount: _userCount, permissions, ...profile }: Profile) {
  const actions = (row: Profile["permissions"][number]) =>
    [row.canView && "view", row.canCreate && "create", row.canEdit && "edit", row.canDelete && "delete"]
      .filter(Boolean)
      .join(",");
  return {
    ...profile,
    ...Object.fromEntries(
      permissions.filter((row) => actions(row)).map((row) => [`permissions.${row.module}`, actions(row)]),
    ),
  };
}
