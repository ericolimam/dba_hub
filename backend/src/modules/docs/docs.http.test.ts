import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";
import { MODULES } from "../../shared/modules.js";
import type { ArchitectureFacts, OpenApiDocument, OpenApiOperation } from "./docs.service.js";
import { operationId } from "./route-catalog.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeEach(async () => {
  ctx = await buildTestApp();
});
afterEach(async () => {
  await ctx.app.close();
});

const get = (url: string, headers: Record<string, string> = tokenFor(ctx.users.admin.id)) =>
  ctx.app.inject({ method: "GET", url, headers });

const operations = (doc: OpenApiDocument) =>
  Object.entries(doc.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({ path, method, ...operation }) as OpenApiOperation & {
      path: string;
      method: string;
    }),
  );

describe("GET /docs", () => {
  it("exige sessão; qualquer utilizador autenticado pode consultar", async () => {
    expect((await get("/docs/openapi", {})).statusCode).toBe(401);
    expect((await get("/docs/architecture", {})).statusCode).toBe(401);
    // O utilizador "reader" dos testes não tem permissões
    expect((await get("/docs/openapi", tokenFor(ctx.users.reader.id))).statusCode).toBe(200);
  });

  it("OpenAPI gerado das rotas: caminhos, parâmetros, corpo, permissões e segurança", async () => {
    const doc = (await get("/docs/openapi")).json() as OpenApiDocument;
    expect(doc.openapi).toBe("3.1.0");
    const all = operations(doc);
    // Cada rota uma vez (sem os HEAD automáticos) e identificadores únicos
    expect(new Set(all.map((op) => op.operationId)).size).toBe(all.length);
    expect(all.some((op) => op.method === "head")).toBe(false);

    const list = doc.paths["/databases"]!.get!;
    expect(list["x-permissions"]).toEqual(["databases.view"]);
    expect(list.parameters.find((p) => p.name === "backup")).toMatchObject({
      in: "query",
      required: false,
      schema: { enum: ["true", "false"] },
    });
    // Sem o regex do formato uuid
    expect(list.parameters.find((p) => p.name === "serverId")?.schema).toEqual({ type: "string", format: "uuid" });

    const create = doc.paths["/databases"]!.post!;
    const body = create.requestBody!.content["application/json"].schema as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(body.properties.isBackup).toEqual({ default: false, type: "boolean" });
    expect(body.required).toEqual(expect.arrayContaining(["name", "serverId", "dbmsId"]));
    expect(create.responses).toHaveProperty("403");

    const update = doc.paths["/databases/{id}/dbms-versions/{entryId}"]!.patch!;
    expect(update.parameters.filter((p) => p.in === "path").map((p) => p.name)).toEqual(["id", "entryId"]);

    expect(doc.paths["/dashboard"]!.get!["x-permissions"]).toEqual(["databases.view", "servers.view"]);
    expect(doc.paths["/health"]!.get!.security).toEqual([]);
    expect(doc.paths["/auth/login"]!.post!["x-service-token"]).toBe(true);
    expect(doc.paths["/preferences"]!.get!["x-permissions"]).toEqual([]);
  });

  it("todas as operações têm resumo traduzido (apiDocs.operations)", async () => {
    const doc = (await get("/docs/openapi")).json() as OpenApiDocument;
    for (const locale of ["pt", "en", "es"]) {
      const messages = JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8"));
      const missing = operations(doc)
        .map((op) => op.operationId)
        .filter(
          (id) =>
            typeof id
              .split(".")
              .reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], messages.apiDocs.operations) !==
            "string",
        );
      expect(missing, locale).toEqual([]);
    }
  });

  it("identificador da operação a partir do método e do caminho", () => {
    expect(operationId("GET", "/databases")).toBe("databases.get");
    expect(operationId("PATCH", "/databases/:id/dbms-versions/:entryId")).toBe("databases.dbmsVersions.patchOne");
    expect(operationId("GET", "/operating-systems/options")).toBe("operatingSystems.options.get");
  });

  it("arquitetura: dependências, modelo de dados do Prisma e módulos", async () => {
    const facts = (await get("/docs/architecture")).json() as ArchitectureFacts;
    expect(facts.backend.name).toBe("dba-hub-backend");
    expect(facts.backend.dependencies).toHaveProperty("fastify");
    expect(facts.backend.node).toMatch(/^v\d+/);

    const database = facts.models.find((model) => model.name === "Database")!;
    expect(database.table).toBe("databases");
    expect(database.documentation).toContain("ambiente vem do servidor");
    expect(database.fields.find((field) => field.name === "isBackup")).toMatchObject({
      column: "is_backup",
      type: "Boolean",
      kind: "scalar",
      hasDefault: true,
    });
    expect(facts.enums.find((item) => item.name === "InfraType")?.values).toEqual(["CLOUD", "ON_PREM"]);
    expect(facts.modules.map((module) => module.key)).toEqual([...MODULES]);
    expect(facts.modules.find((module) => module.key === "infrastructure")?.actions).toEqual(["view"]);
    expect(facts.routes).toBeGreaterThan(80);
  });
});
