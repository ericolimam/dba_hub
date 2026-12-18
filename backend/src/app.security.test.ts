import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requirePermission } from "./plugins/auth.js";
import { PASSWORD, buildTestApp, tokenFor } from "./test/helpers.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeAll(async () => {
  ctx = await buildTestApp({}, { loginRateLimit: { max: 3, timeWindow: 60_000 } });
});

afterAll(async () => {
  await ctx.app.close();
});

/** Todas as rotas registadas, a partir de printRoutes ("/servers/:id (GET, HEAD, PATCH, DELETE)"). */
function allRoutes() {
  const routes: { method: string; url: string }[] = [];
  for (const line of ctx.app.printRoutes({ commonPrefix: false }).split("\n")) {
    const match = /(\/\S*) \(([A-Z, ]+)\)/.exec(line);
    const [, url, methods] = match ?? [];
    if (!url || !methods) continue;
    for (const method of methods.split(", ")) {
      if (method === "HEAD" || method === "OPTIONS") continue;
      routes.push({ method, url: url.replace(/:\w+/g, "00000000-0000-4000-8000-000000000000") });
    }
  }
  return routes;
}

describe("segurança: autenticação em todas as rotas", () => {
  it("só /health responde sem X-Internal-Token", async () => {
    const open: string[] = [];
    for (const route of allRoutes()) {
      const res = await ctx.app.inject({ method: route.method as "GET", url: route.url });
      if (res.statusCode !== 401) open.push(`${route.method} ${route.url} -> ${res.statusCode}`);
    }
    expect(open).toEqual(["GET /health -> 200"]);
  });

  it("um token de serviço (sem utilizador) só serve para o login", async () => {
    const accepted: string[] = [];
    for (const route of allRoutes()) {
      if (route.url === "/health") continue;
      const res = await ctx.app.inject({ method: route.method as "GET", url: route.url, headers: tokenFor(null) });
      if (res.statusCode !== 401) accepted.push(`${route.method} ${route.url}`);
    }
    expect(accepted).toEqual(["POST /auth/login"]);
  });

  it("rejeita token inválido e utilizador inativo", async () => {
    const bad = await ctx.app.inject({ method: "GET", url: "/auth/me", headers: { "x-internal-token": "a.b" } });
    expect(bad.json().error.code).toBe("INTERNAL_TOKEN_INVALID");
    const inactive = await ctx.app.inject({ method: "GET", url: "/auth/me", headers: tokenFor(ctx.users.inactive.id) });
    expect(inactive.statusCode).toBe(401);
    expect(inactive.json().error.code).toBe("SESSION_INVALID");
  });
});

describe("login e sessão", () => {
  it("POST /auth/login devolve o utilizador e GET /auth/me as permissões atuais", async () => {
    const login = await ctx.app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { ...tokenFor(null), "x-client-ip": "192.0.2.1" },
      payload: { email: "reader@test.local", password: PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().user).toMatchObject({ email: "reader@test.local", profileName: "Consulta" });
    expect(login.json().user).not.toHaveProperty("passwordHash");

    const me = await ctx.app.inject({ method: "GET", url: "/auth/me", headers: tokenFor(ctx.users.reader.id) });
    expect(me.json().user.permissions).toEqual(["servers.view"]);
  });

  it("utilizador inativo recebe USER_INACTIVE", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { ...tokenFor(null), "x-client-ip": "192.0.2.2" },
      payload: { email: "inactive@test.local", password: PASSWORD },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("USER_INACTIVE");
  });
});

describe("segurança: permissões por módulo e ação", () => {
  it("requirePermission bloqueia quem não tem a permissão", async () => {
    const { app, users } = await buildTestApp({}, {}, (instance) => {
      instance.get("/test/servers", { preHandler: requirePermission("servers", "view") }, async () => ({ ok: true }));
      instance.delete("/test/servers", { preHandler: requirePermission("servers", "delete") }, async () => ({
        ok: true,
      }));
    });
    try {
      const view = await app.inject({ method: "GET", url: "/test/servers", headers: tokenFor(users.reader.id) });
      const remove = await app.inject({ method: "DELETE", url: "/test/servers", headers: tokenFor(users.reader.id) });
      const adminRemove = await app.inject({ method: "DELETE", url: "/test/servers", headers: tokenFor(users.admin.id) });
      expect([view.statusCode, remove.statusCode, adminRemove.statusCode]).toEqual([200, 403, 200]);
      expect(remove.json().error.code).toBe("FORBIDDEN");
    } finally {
      await app.close();
    }
  });
});

describe("segurança: limite de tentativas de login", () => {
  const attempt = (email: string, password: string, ip = "203.0.113.10") =>
    ctx.app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { ...tokenFor(null), "x-client-ip": ip },
      payload: { email, password },
    });

  it("bloqueia o mesmo e-mail e IP após o limite, com TOO_MANY_ATTEMPTS", async () => {
    for (let i = 0; i < 3; i++) expect((await attempt("admin@test.local", "errada")).statusCode).toBe(401);

    const blocked = await attempt("admin@test.local", PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error).toMatchObject({ code: "TOO_MANY_ATTEMPTS" });
    expect(blocked.json().error.details.retryAfterSeconds).toBeGreaterThan(0);

    // Outro e-mail ou outro IP não são afetados
    expect((await attempt("reader@test.local", PASSWORD)).statusCode).toBe(200);
    expect((await attempt("admin@test.local", PASSWORD, "198.51.100.7")).statusCode).toBe(200);
  });
});
