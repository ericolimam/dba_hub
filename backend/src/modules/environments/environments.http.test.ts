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

describe("HTTP /environments, /services, /operating-systems, /dbms e opções", () => {
  it("ambiente: cor validada e guardada em minúsculas; em uso não é eliminado", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const invalid = await ctx.app.inject({
      method: "POST",
      url: "/environments",
      headers: admin,
      payload: { name: "Produção", color: "vermelho" },
    });
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");

    const created = await ctx.app.inject({
      method: "POST",
      url: "/environments",
      headers: admin,
      payload: { name: "Produção", color: "#DC2626" },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ color: "#dc2626", active: true });
    const id: string = created.json().id;

    const dup = await ctx.app.inject({
      method: "POST",
      url: "/environments",
      headers: admin,
      payload: { name: "PRODUÇÃO", color: "#000000" },
    });
    expect(dup.json().error.code).toBe("ENVIRONMENT_NAME_TAKEN");

    ctx.environmentRepository.dependents.set(id, 3);
    const inUse = await ctx.app.inject({ method: "DELETE", url: `/environments/${id}`, headers: admin });
    expect(inUse.json().error.code).toBe("ENVIRONMENT_IN_USE");

    const options = await ctx.app.inject({ method: "GET", url: "/environments/options", headers: admin });
    expect(options.json().data).toEqual([{ id, name: "Produção", color: "#dc2626", active: true }]);
  });

  it("serviço: CRUD com auditoria", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const created = await ctx.app.inject({ method: "POST", url: "/services", headers: admin, payload: { name: "Backup" } });
    expect(created.statusCode).toBe(201);
    const id: string = created.json().id;
    await ctx.app.inject({ method: "PATCH", url: `/services/${id}`, headers: admin, payload: { name: "Backup diário" } });
    const removed = await ctx.app.inject({ method: "DELETE", url: `/services/${id}`, headers: admin });
    expect(removed.statusCode).toBe(204);
    expect(ctx.auditRepository.entries.filter((e) => e.module === "services").map((e) => e.action)).toEqual([
      "CREATE",
      "UPDATE",
      "DELETE",
    ]);
  });

  it("SO e SGBD usam os fornecedores; as opções de fornecedores servem os seus formulários", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const vendor = await ctx.app.inject({ method: "POST", url: "/vendors", headers: admin, payload: { name: "Canonical" } });
    const vendorId: string = vendor.json().id;

    const os = await ctx.app.inject({
      method: "POST",
      url: "/operating-systems",
      headers: admin,
      payload: { name: "Ubuntu Server", version: "24.04 LTS", vendorId },
    });
    expect(os.statusCode).toBe(201);
    expect(os.json()).toMatchObject({ vendor: { id: vendorId, name: "Canonical" }, logoId: null });

    const dbms = await ctx.app.inject({ method: "POST", url: "/dbms", headers: admin, payload: { name: "MongoDB" } });
    expect(dbms.json()).toMatchObject({ vendorId: null, vendor: null });

    const list = await ctx.app.inject({
      method: "GET",
      url: `/operating-systems?vendorId=${vendorId}&sort=vendor`,
      headers: admin,
    });
    expect(list.json()).toMatchObject({ total: 1 });

    const vendorOptions = await ctx.app.inject({ method: "GET", url: "/vendors/options", headers: admin });
    expect(vendorOptions.json().data).toContainEqual({ id: vendorId, name: "Canonical", logoId: null, active: true });
  });

  it("sem permissões: 403 nas listas e nas opções", async () => {
    // O perfil de leitura dos testes só tem servers.view: vê as opções de ambientes e SO (para servidores)
    const reader = tokenFor(ctx.users.reader.id);
    const status = async (url: string) => (await ctx.app.inject({ method: "GET", url, headers: reader })).statusCode;
    expect(await status("/environments")).toBe(403);
    expect(await status("/environments/options")).toBe(200);
    expect(await status("/operating-systems/options")).toBe(200);
    expect(await status("/dbms/options")).toBe(403);
    expect(await status("/services/options")).toBe(403);
    expect(await status("/vendors/options")).toBe(403);
  });
});
