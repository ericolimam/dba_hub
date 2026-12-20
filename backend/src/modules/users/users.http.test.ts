import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeAll(async () => {
  ctx = await buildTestApp();
});

afterAll(async () => {
  await ctx.app.close();
});

describe("HTTP /profiles, /users, /account e /audit", () => {
  it("perfil e utilizador de ponta a ponta, visíveis na auditoria", async () => {
    const admin = tokenFor(ctx.users.admin.id);

    const profile = await ctx.app.inject({
      method: "POST",
      url: "/profiles",
      headers: admin,
      payload: {
        name: "DBA",
        permissions: [{ module: "databases", canView: false, canCreate: true, canEdit: true, canDelete: false }],
      },
    });
    expect(profile.statusCode).toBe(201);
    const profileId: string = profile.json().id;
    expect(profile.json().permissions.find((row: { module: string }) => row.module === "databases")).toMatchObject({
      canView: true,
    });

    const options = await ctx.app.inject({ method: "GET", url: "/profiles/options", headers: admin });
    expect(options.json().data).toEqual([{ id: profileId, name: "DBA", active: true }]);

    const user = await ctx.app.inject({
      method: "POST",
      url: "/users",
      headers: admin,
      payload: { name: "Ana Silva", email: "Ana@Empresa.pt", profileId, password: "segredo-123" },
    });
    expect(user.statusCode).toBe(201);
    expect(user.json()).toMatchObject({ email: "ana@empresa.pt", profile: { name: "DBA" }, phone: null });
    expect(user.json()).not.toHaveProperty("passwordHash");

    const shortPassword = await ctx.app.inject({
      method: "POST",
      url: `/users/${user.json().id}/password`,
      headers: admin,
      payload: { password: "curta" },
    });
    expect(shortPassword.json().error.code).toBe("VALIDATION_ERROR");

    const audit = await ctx.app.inject({
      method: "GET",
      url: "/audit?module=users&action=CREATE&period=24h&sort=occurredAt&order=desc",
      headers: admin,
    });
    expect(audit.statusCode).toBe(200);
    expect(audit.json()).toMatchObject({ total: 1, data: [{ entityLabel: "Ana Silva", userName: "Utilizador Teste" }] });

    const auditUsers = await ctx.app.inject({ method: "GET", url: "/audit/users", headers: admin });
    expect(auditUsers.json().data).toEqual([{ id: ctx.users.admin.id, name: "Utilizador Teste" }]);
  });

  it("sem permissões: 403 em perfis, utilizadores, opções de perfis e auditoria", async () => {
    const reader = tokenFor(ctx.users.reader.id);
    for (const url of ["/profiles", "/profiles/options", "/users", "/audit", "/audit/users"]) {
      const res = await ctx.app.inject({ method: "GET", url, headers: reader });
      expect(res.statusCode, url).toBe(403);
    }
  });

  it("filtros inválidos da auditoria são recusados", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const res = await ctx.app.inject({ method: "GET", url: "/audit?module=xpto", headers: admin });
    expect(res.json().error.code).toBe("VALIDATION_ERROR");
  });
});
