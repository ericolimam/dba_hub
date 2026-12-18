import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PNG_1X1, buildTestApp, multipartFile, tokenFor } from "../../test/helpers.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeAll(async () => {
  ctx = await buildTestApp();
});

afterAll(async () => {
  await ctx.app.close();
});

describe("HTTP /vendors e /images", () => {
  it("CRUD completo com logótipo, permissões e auditoria", async () => {
    const admin = tokenFor(ctx.users.admin.id);

    const upload = await ctx.app.inject({ method: "POST", url: "/images", ...withPng(admin) });
    expect(upload.statusCode).toBe(201);
    const logoId: string = upload.json().id;

    const image = await ctx.app.inject({ method: "GET", url: `/images/${logoId}`, headers: admin });
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.headers["cache-control"]).toContain("immutable");
    expect(image.rawPayload.equals(PNG_1X1)).toBe(true);
    const cached = await ctx.app.inject({
      method: "GET",
      url: `/images/${logoId}`,
      headers: { ...admin, "if-none-match": `"${logoId}"` },
    });
    expect(cached.statusCode).toBe(304);

    const created = await ctx.app.inject({
      method: "POST",
      url: "/vendors",
      headers: admin,
      payload: { name: "  Oracle  ", logoId },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ name: "Oracle", logoId, active: true, createdBy: { id: ctx.users.admin.id } });
    const id: string = created.json().id;

    const list = await ctx.app.inject({ method: "GET", url: "/vendors?q=orac&sort=name&order=desc", headers: admin });
    expect(list.json()).toMatchObject({ total: 1, data: [{ id }] });

    const patched = await ctx.app.inject({ method: "PATCH", url: `/vendors/${id}`, headers: admin, payload: { active: false } });
    expect(patched.json().active).toBe(false);

    const empty = await ctx.app.inject({ method: "PATCH", url: `/vendors/${id}`, headers: admin, payload: {} });
    expect(empty.json().error.code).toBe("VALIDATION_ERROR");

    const removed = await ctx.app.inject({ method: "DELETE", url: `/vendors/${id}`, headers: admin });
    expect(removed.statusCode).toBe(204);
    expect((await ctx.app.inject({ method: "GET", url: `/images/${logoId}`, headers: admin })).statusCode).toBe(404);
    expect(ctx.auditRepository.entries.filter((e) => e.module === "vendors").map((e) => e.action)).toEqual([
      "CREATE",
      "UPDATE",
      "DELETE",
    ]);
  });

  it("utilizador sem permissão não vê nem altera fornecedores", async () => {
    // O perfil de leitura dos testes só tem servers.view
    const reader = tokenFor(ctx.users.reader.id);
    const list = await ctx.app.inject({ method: "GET", url: "/vendors", headers: reader });
    const create = await ctx.app.inject({ method: "POST", url: "/vendors", headers: reader, payload: { name: "X" } });
    expect([list.statusCode, create.statusCode]).toEqual([403, 403]);
  });

  it("rejeita ficheiros que não são imagens (pelo conteúdo, não pelo tipo declarado)", async () => {
    const admin = tokenFor(ctx.users.admin.id);
    const svg = multipartFile(Buffer.from("<svg onload='alert(1)'></svg>"), "logo.png", "image/png");
    const res = await ctx.app.inject({ method: "POST", url: "/images", headers: { ...admin, ...svg.headers }, payload: svg.payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("FILE_TYPE_NOT_ALLOWED");
  });
});

/** Pedido multipart com o PNG de teste, autenticado. */
function withPng(auth: Record<string, string>) {
  const file = multipartFile(PNG_1X1);
  return { headers: { ...auth, ...file.headers }, payload: file.payload };
}
