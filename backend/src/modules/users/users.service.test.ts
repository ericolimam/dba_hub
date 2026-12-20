import { beforeEach, describe, expect, it } from "vitest";
import { LIST_ALL, PNG_1X1, actorWith } from "../../test/helpers.js";
import { verifyPassword } from "../../lib/password.js";
import { fullAccess } from "../../shared/modules.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryImageRepository } from "../images/images.repository.js";
import { ImageService } from "../images/images.service.js";
import { InMemoryProfileRepository } from "../profiles/profiles.in-memory.js";
import { InMemoryUserRepository } from "./users.in-memory.js";
import { UserService } from "./users.service.js";

const actor = actorWith();

describe("UserService", () => {
  let profiles: InMemoryProfileRepository;
  let repository: InMemoryUserRepository;
  let images: InMemoryImageRepository;
  let audit: InMemoryAuditRepository;
  let service: UserService;
  let adminProfileId: string;
  let readerProfileId: string;

  const input = (overrides: Record<string, unknown> = {}) => ({
    name: "Ana Silva",
    email: "ana@empresa.pt",
    phone: null,
    photoId: null,
    profileId: readerProfileId,
    active: true,
    password: "segredo-123",
    ...overrides,
  });

  beforeEach(async () => {
    profiles = new InMemoryProfileRepository();
    repository = new InMemoryUserRepository(profiles);
    images = new InMemoryImageRepository();
    audit = new InMemoryAuditRepository();
    service = new UserService(repository, profiles, new ImageService(images), new AuditService(audit));

    const admin = await profiles.create({ name: "Administrador", description: null, permissions: fullAccess(), active: true }, actor.userId);
    profiles.items[0]!.isSystem = true;
    adminProfileId = admin.id;
    readerProfileId = (await profiles.create({ name: "Consulta", description: null, permissions: [], active: true }, actor.userId)).id;
  });

  it("cria com a password em hash e sem a guardar na auditoria", async () => {
    const user = await service.create(actor, input());
    expect(user).toMatchObject({ email: "ana@empresa.pt", profile: { name: "Consulta" } });
    expect(await verifyPassword("segredo-123", (await repository.getPasswordHash(user.id))!)).toBe(true);
    expect(JSON.stringify(audit.entries)).not.toContain("segredo-123");
    expect(JSON.stringify(audit.entries)).not.toContain("scrypt");
  });

  it("impede e-mails repetidos e perfis inexistentes ou inativos", async () => {
    await service.create(actor, input());
    await expect(service.create(actor, input({ name: "Outra" }))).rejects.toMatchObject({ code: "USER_EMAIL_TAKEN" });
    await expect(
      service.create(actor, input({ email: "x@empresa.pt", profileId: "00000000-0000-4000-8000-000000000000" })),
    ).rejects.toMatchObject({ code: "PROFILE_NOT_FOUND" });
    await profiles.update(readerProfileId, { active: false });
    await expect(service.create(actor, input({ email: "y@empresa.pt" }))).rejects.toMatchObject({
      code: "PROFILE_INACTIVE",
    });
  });

  it("pesquisa por nome ou e-mail e filtra por perfil", async () => {
    await service.create(actor, input());
    await service.create(actor, input({ name: "Bruno Costa", email: "bruno@empresa.pt", profileId: adminProfileId }));
    expect((await service.list({ ...LIST_ALL, q: "BRUNO@" })).data.map((u) => u.name)).toEqual(["Bruno Costa"]);
    expect((await service.list({ ...LIST_ALL, profileId: readerProfileId })).data.map((u) => u.name)).toEqual([
      "Ana Silva",
    ]);
  });

  it("o próprio utilizador não se inativa, não muda de perfil e não se elimina", async () => {
    const user = await service.create(actor, input());
    const self = actorWith([], { userId: user.id });
    await expect(service.update(self, user.id, { active: false })).rejects.toMatchObject({ code: "USER_SELF_LOCKOUT" });
    await expect(service.update(self, user.id, { profileId: adminProfileId })).rejects.toMatchObject({
      code: "USER_SELF_LOCKOUT",
    });
    await expect(service.remove(self, user.id)).rejects.toMatchObject({ code: "USER_SELF_LOCKOUT" });
    await expect(service.update(self, user.id, { phone: "910000000" })).resolves.toMatchObject({ phone: "910000000" });
  });

  it("fica sempre pelo menos um Administrador ativo", async () => {
    const admin = await service.create(actor, input({ email: "admin@empresa.pt", profileId: adminProfileId }));
    await expect(service.update(actor, admin.id, { active: false })).rejects.toMatchObject({ code: "LAST_ADMIN" });
    await expect(service.update(actor, admin.id, { profileId: readerProfileId })).rejects.toMatchObject({
      code: "LAST_ADMIN",
    });
    await expect(service.remove(actor, admin.id)).rejects.toMatchObject({ code: "LAST_ADMIN" });

    await service.create(actor, input({ email: "admin2@empresa.pt", profileId: adminProfileId }));
    await expect(service.update(actor, admin.id, { active: false })).resolves.toMatchObject({ active: false });
  });

  it("só elimina utilizadores sem atividade, e apaga a fotografia", async () => {
    const photo = await images.create({ data: PNG_1X1, mimeType: "image/png", createdById: actor.userId });
    const user = await service.create(actor, input({ photoId: photo.id }));
    repository.activity.set(user.id, 3);
    await expect(service.remove(actor, user.id)).rejects.toMatchObject({ code: "USER_IN_USE" });
    repository.activity.clear();
    await service.remove(actor, user.id);
    expect(await images.exists(photo.id)).toBe(false);
    expect(audit.entries.at(-1)).toMatchObject({ action: "DELETE", entityLabel: "Ana Silva" });
  });

  it("redefinição pelo administrador e alteração da própria password", async () => {
    const user = await service.create(actor, input());
    await service.resetPassword(actor, user.id, "nova-password-1");
    expect(await verifyPassword("nova-password-1", (await repository.getPasswordHash(user.id))!)).toBe(true);
    expect(audit.entries.at(-1)).toMatchObject({ action: "UPDATE", after: { passwordChanged: true } });

    const self = actorWith([], { userId: user.id, name: user.name });
    await expect(service.changeOwnPassword(self, "errada", "outra-password-2")).rejects.toMatchObject({
      code: "INVALID_CURRENT_PASSWORD",
    });
    await service.changeOwnPassword(self, "nova-password-1", "outra-password-2");
    expect(await verifyPassword("outra-password-2", (await repository.getPasswordHash(user.id))!)).toBe(true);
  });

  it("O meu perfil: altera nome, telefone e fotografia, com auditoria", async () => {
    const user = await service.create(actor, input());
    const self = actorWith([], { userId: user.id, name: user.name });
    const updated = await service.updateAccount(self, { name: "Ana M. Silva", phone: "+351 910 000 000" });
    expect(updated).toMatchObject({ name: "Ana M. Silva", phone: "+351 910 000 000", email: "ana@empresa.pt" });
    expect(audit.entries.at(-1)).toMatchObject({
      userId: user.id,
      action: "UPDATE",
      before: { name: "Ana Silva", phone: null },
      after: { name: "Ana M. Silva", phone: "+351 910 000 000" },
    });
  });
});
