import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";
import { MAX_PREFERENCES } from "./preferences.service.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeEach(async () => {
  ctx = await buildTestApp();
});

afterEach(async () => {
  await ctx.app.close();
});

const put = (userId: string, payload: unknown) =>
  ctx.app.inject({ method: "PUT", url: "/preferences", headers: tokenFor(userId), payload: payload as object });
const get = (userId: string) => ctx.app.inject({ method: "GET", url: "/preferences", headers: tokenFor(userId) });

describe("/preferences", () => {
  it("cada utilizador grava, lê e apaga as suas preferências, sem auditoria", async () => {
    const admin = ctx.users.admin.id;
    const reader = ctx.users.reader.id;
    const value = { hidden: ["createdAt", "createdBy"], widths: { name: 220 } };

    expect((await put(admin, { key: "table:/servers", value })).statusCode).toBe(204);
    expect((await get(admin)).json().data).toEqual({ "table:/servers": value });

    // Substitui o valor da mesma chave
    await put(admin, { key: "table:/servers", value: { hidden: [] } });
    expect((await get(admin)).json().data["table:/servers"]).toEqual({ hidden: [] });

    // Outro utilizador não vê as do admin
    expect((await get(reader)).json().data).toEqual({});

    // null apaga
    expect((await put(admin, { key: "table:/servers", value: null })).statusCode).toBe(204);
    expect((await get(admin)).json().data).toEqual({});

    expect(ctx.auditRepository.entries).toHaveLength(0);
  });

  it("valida a chave e o tamanho; limita o número de preferências; exige sessão", async () => {
    const admin = ctx.users.admin.id;
    expect((await put(admin, { key: "tem espaços", value: 1 })).statusCode).toBe(400);
    expect((await put(admin, { key: "x".repeat(101), value: 1 })).statusCode).toBe(400);
    expect((await put(admin, { key: "big", value: "x".repeat(20_000) })).statusCode).toBe(400);

    for (let index = 0; index < MAX_PREFERENCES; index += 1) {
      await ctx.preferenceRepository.set(admin, `k${index}`, index);
    }
    const over = await put(admin, { key: "one-more", value: 1 });
    expect(over.statusCode).toBe(400);
    expect(over.json().error.code).toBe("PREFERENCE_LIMIT_REACHED");
    // Atualizar uma existente continua a ser possível
    expect((await put(admin, { key: "k0", value: 2 })).statusCode).toBe(204);

    const anonymous = await ctx.app.inject({ method: "GET", url: "/preferences" });
    expect(anonymous.statusCode).toBe(401);
  });
});
