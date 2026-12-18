import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "../../shared/modules.js";
import { ADMIN_PROFILE, PASSWORD, TEST_NOW, makeUser } from "../../test/helpers.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";

function setup(...users: ReturnType<typeof makeUser>[]) {
  const repository = new InMemoryAuthRepository(users);
  return { repository, service: new AuthService(repository, () => TEST_NOW) };
}

describe("AuthService.login", () => {
  it("devolve o utilizador da sessão com as permissões do perfil e regista o login", async () => {
    const { service, repository } = setup(
      makeUser({
        id: "u1",
        email: "ana@test.local",
        profile: {
          id: "p1",
          name: "Operador",
          isSystem: false,
          active: true,
          permissions: [
            { module: "servers", canView: false, canCreate: false, canEdit: true, canDelete: false },
            { module: "desconhecido", canView: true, canCreate: true, canEdit: true, canDelete: true },
          ],
        },
      }),
    );
    const user = await service.login("ANA@test.local", PASSWORD);
    // Editar implica ver; módulos desconhecidos são ignorados
    expect(user).toEqual({
      id: "u1",
      name: "Utilizador Teste",
      email: "ana@test.local",
      photoId: null,
      profileName: "Operador",
      permissions: ["servers.view", "servers.edit"],
    });
    expect(repository.logins).toEqual([{ userId: "u1", at: TEST_NOW }]);
  });

  it("rejeita password errada e e-mail inexistente com o mesmo erro", async () => {
    const { service } = setup(makeUser({ id: "u1", email: "ana@test.local" }));
    await expect(service.login("ana@test.local", "errada")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(service.login("ninguem@test.local", PASSWORD)).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });

  it("bloqueia utilizador inativo", async () => {
    const { service, repository } = setup(makeUser({ id: "u1", email: "ana@test.local", active: false }));
    await expect(service.login("ana@test.local", PASSWORD)).rejects.toMatchObject({ code: "USER_INACTIVE" });
    expect(repository.logins).toEqual([]);
  });

  it("perfil inativo não dá permissões", async () => {
    const { service } = setup(
      makeUser({ id: "u1", email: "ana@test.local", profile: { ...ADMIN_PROFILE, isSystem: false, active: false } }),
    );
    expect((await service.login("ana@test.local", PASSWORD)).permissions).toEqual([]);
  });

  it("o perfil de sistema tem sempre todas as permissões", async () => {
    const { service } = setup(
      makeUser({ id: "u1", email: "ana@test.local", profile: { ...ADMIN_PROFILE, permissions: [] } }),
    );
    const actor = await service.resolveActor("u1");
    expect([...(actor?.permissions ?? [])]).toEqual(ALL_PERMISSIONS);
  });
});

describe("AuthService.resolveActor", () => {
  it("devolve null para utilizador inexistente ou inativo", async () => {
    const { service } = setup(makeUser({ id: "u1", email: "ana@test.local", active: false }));
    expect(await service.resolveActor("u1")).toBeNull();
    expect(await service.resolveActor("u2")).toBeNull();
  });
});
