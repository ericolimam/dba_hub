import { afterEach, describe, expect, it } from "vitest";
import type { App } from "./app.js";
import { buildTestApp, tokenFor } from "./test/helpers.js";

let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("HTTP base", () => {
  it("GET /health responde ok quando a base de dados está acessível", async () => {
    ({ app } = await buildTestApp());
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", database: "up" });
  });

  it("GET /health responde 503 quando a base de dados falha", async () => {
    ({ app } = await buildTestApp({
      checkDatabase: async () => {
        throw new Error("down");
      },
    }));
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: "error", database: "down" });
  });

  it("rota inexistente devolve o formato de erro padrão (e 401 sem token, para não revelar rotas)", async () => {
    let users;
    ({ app, users } = await buildTestApp());
    const response = await app.inject({ method: "GET", url: "/nao-existe", headers: tokenFor(users.reader.id) });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: { code: "ROUTE_NOT_FOUND", message: "Rota não encontrada" } });

    const anonymous = await app.inject({ method: "GET", url: "/nao-existe" });
    expect(anonymous.statusCode).toBe(401);
  });

  it("envia cabeçalhos de segurança", async () => {
    ({ app } = await buildTestApp());
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });
});
