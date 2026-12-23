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

describe("HTTP /applications", () => {
  it("CRUD com auditoria, nome único e descrição opcional", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const created = await ctx.app.inject({
      method: "POST",
      url: "/applications",
      headers: admin,
      payload: { name: "Portal do Passageiro", description: "  " },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ name: "Portal do Passageiro", description: null, active: true });
    const id: string = created.json().id;

    const dup = await ctx.app.inject({
      method: "POST",
      url: "/applications",
      headers: admin,
      payload: { name: "PORTAL DO PASSAGEIRO" },
    });
    expect(dup.json().error.code).toBe("APPLICATION_NAME_TAKEN");

    const updated = await ctx.app.inject({
      method: "PATCH",
      url: `/applications/${id}`,
      headers: admin,
      payload: { description: "Site público", active: false },
    });
    expect(updated.json()).toMatchObject({ description: "Site público", active: false });

    const list = await ctx.app.inject({ method: "GET", url: "/applications?q=público&active=false", headers: admin });
    expect(list.json()).toMatchObject({ total: 1, data: [{ id }] });

    const removed = await ctx.app.inject({ method: "DELETE", url: `/applications/${id}`, headers: admin });
    expect(removed.statusCode).toBe(204);
    const missing = await ctx.app.inject({ method: "GET", url: `/applications/${id}`, headers: admin });
    expect(missing.json().error.code).toBe("APPLICATION_NOT_FOUND");

    expect(ctx.auditRepository.entries.filter((e) => e.module === "applications").map((e) => e.action)).toEqual([
      "CREATE",
      "UPDATE",
      "DELETE",
    ]);
  });

  it("respeita as permissões do módulo", async () => {
    const reader = tokenFor(ctx.users.reader.id);
    const forbidden = await ctx.app.inject({ method: "GET", url: "/applications", headers: reader });
    expect(forbidden.statusCode).toBe(403);

    ctx.authRepository.users.find((user) => user.id === ctx.users.reader.id)!.profile = {
      ...ctx.users.reader.profile,
      permissions: [{ module: "applications", canView: true, canCreate: false, canEdit: false, canDelete: false }],
    };
    expect((await ctx.app.inject({ method: "GET", url: "/applications", headers: reader })).statusCode).toBe(200);
    const create = await ctx.app.inject({ method: "POST", url: "/applications", headers: reader, payload: { name: "X" } });
    expect(create.statusCode).toBe(403);
  });
});
