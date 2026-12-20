import { beforeEach, describe, expect, it } from "vitest";
import { LIST_ALL, actorWith } from "../../test/helpers.js";
import { MODULES, fullAccess } from "../../shared/modules.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryProfileRepository } from "./profiles.in-memory.js";
import { ProfileService } from "./profiles.service.js";

const actor = actorWith();
const base = { description: null, permissions: [], active: true };

describe("ProfileService", () => {
  let repository: InMemoryProfileRepository;
  let audit: InMemoryAuditRepository;
  let service: ProfileService;

  beforeEach(() => {
    repository = new InMemoryProfileRepository();
    audit = new InMemoryAuditRepository();
    service = new ProfileService(repository, new AuditService(audit));
  });

  it("guarda a matriz completa, com ver implícito em incluir/editar/excluir", async () => {
    const profile = await service.create(actor, {
      ...base,
      name: "DBA",
      permissions: [{ module: "servers", canView: false, canCreate: false, canEdit: true, canDelete: false }],
    });
    expect(profile.permissions).toHaveLength(MODULES.length);
    expect(profile.permissions.find((row) => row.module === "servers")).toEqual({
      module: "servers",
      canView: true,
      canCreate: false,
      canEdit: true,
      canDelete: false,
    });
    expect(profile.permissions.find((row) => row.module === "vendors")?.canView).toBe(false);
  });

  it("impede nomes repetidos sem distinguir maiúsculas", async () => {
    await service.create(actor, { ...base, name: "DBA" });
    await expect(service.create(actor, { ...base, name: "dba" })).rejects.toMatchObject({ code: "PROFILE_NAME_TAKEN" });
  });

  it("o perfil de sistema não muda de permissões nem de estado, e não é eliminado", async () => {
    const admin = await service.create(actor, { ...base, name: "Administrador", permissions: fullAccess() });
    repository.items[0]!.isSystem = true;
    await expect(service.update(actor, admin.id, { active: false })).rejects.toMatchObject({
      code: "PROFILE_SYSTEM_LOCKED",
    });
    await expect(service.update(actor, admin.id, { permissions: [] })).rejects.toMatchObject({
      code: "PROFILE_SYSTEM_LOCKED",
    });
    await expect(service.remove(actor, admin.id)).rejects.toMatchObject({ code: "PROFILE_SYSTEM_LOCKED" });
    // O nome e a descrição podem mudar
    await expect(service.update(actor, admin.id, { description: "Acesso total" })).resolves.toMatchObject({
      description: "Acesso total",
    });
  });

  it("quem altera o próprio perfil não pode retirar-se a edição de perfis nem inativá-lo", async () => {
    const own = await service.create(actor, { ...base, name: "Gestores", permissions: fullAccess() });
    const self = actorWith([], { profileId: own.id });
    const withoutProfilesEdit = fullAccess().map((row) => (row.module === "profiles" ? { ...row, canEdit: false } : row));
    await expect(service.update(self, own.id, { permissions: withoutProfilesEdit })).rejects.toMatchObject({
      code: "PROFILE_SELF_LOCKOUT",
    });
    await expect(service.update(self, own.id, { active: false })).rejects.toMatchObject({
      code: "PROFILE_SELF_LOCKOUT",
    });
    // Outro utilizador (outro perfil) pode
    await expect(service.update(actor, own.id, { active: false })).resolves.toMatchObject({ active: false });
  });

  it("não elimina perfis com utilizadores", async () => {
    const profile = await service.create(actor, { ...base, name: "Consulta" });
    repository.items[0]!.userCount = 2;
    await expect(service.remove(actor, profile.id)).rejects.toMatchObject({ code: "PROFILE_IN_USE" });
    repository.items[0]!.userCount = 0;
    await service.remove(actor, profile.id);
    expect((await service.list(LIST_ALL)).total).toBe(0);
  });

  it("a auditoria mostra só os módulos cujas permissões mudaram", async () => {
    const profile = await service.create(actor, {
      ...base,
      name: "DBA",
      permissions: [
        { module: "servers", canView: true, canCreate: false, canEdit: false, canDelete: false },
        { module: "databases", canView: true, canCreate: false, canEdit: false, canDelete: false },
      ],
    });
    expect(audit.entries[0]?.after).toMatchObject({ "permissions.servers": "view", "permissions.databases": "view" });

    await service.update(actor, profile.id, {
      permissions: [
        { module: "servers", canView: true, canCreate: true, canEdit: true, canDelete: false },
        { module: "databases", canView: true, canCreate: false, canEdit: false, canDelete: false },
      ],
    });
    expect(audit.entries[1]).toMatchObject({
      action: "UPDATE",
      before: { "permissions.servers": "view" },
      after: { "permissions.servers": "view,create,edit" },
    });
  });
});
