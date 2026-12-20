import { readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { z, type ZodType } from "zod";
import { MODULES, actionsOf } from "../../shared/modules.js";
import { operationId, type RouteInfo } from "./route-catalog.js";

type JsonSchema = Record<string, unknown> & { properties?: Record<string, JsonSchema>; required?: string[] };

interface Parameter {
  name: string;
  in: "path" | "query";
  required: boolean;
  schema: JsonSchema;
}

export interface OpenApiOperation {
  operationId: string;
  tags: string[];
  parameters: Parameter[];
  requestBody?: { required: true; content: { "application/json": { schema: JsonSchema } } };
  security: Record<string, string[]>[];
  responses: Record<string, { description: string; content?: object }>;
  /** Permissões aceites (basta uma); [] = qualquer utilizador autenticado. */
  "x-permissions": string[];
  /** Aceita o token de serviço do Next.js (sem utilizador). */
  "x-service-token": boolean;
}

export interface OpenApiDocument {
  openapi: "3.1.0";
  info: { title: string; version: string; description: string };
  servers: { url: string; description: string }[];
  tags: { name: string }[];
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: { securitySchemes: object; schemas: object };
}

/** Dados da arquitetura que só o backend conhece: dependências, modelo de dados e módulos. */
export interface ArchitectureFacts {
  backend: {
    name: string;
    version: string;
    node: string;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  models: {
    name: string;
    table: string;
    documentation: string | null;
    fields: {
      name: string;
      column: string;
      type: string;
      kind: "scalar" | "object" | "enum" | "unsupported";
      list: boolean;
      required: boolean;
      id: boolean;
      unique: boolean;
      hasDefault: boolean;
    }[];
  }[];
  enums: { name: string; values: string[] }[];
  modules: { key: string; actions: readonly string[] }[];
  routes: number;
}

/** Tira o ruído do esquema gerado: o regex de formatos conhecidos (uuid, email) e limites "infinitos". */
function simplify(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(simplify);
  if (!value || typeof value !== "object") return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "pattern" && "format" in value) continue;
    if ((key === "maximum" || key === "minimum") && Math.abs(item as number) >= Number.MAX_SAFE_INTEGER) continue;
    result[key] = simplify(item);
  }
  return result;
}

/** Esquema JSON (2020-12, como o OpenAPI 3.1) do que o cliente envia. */
function toJsonSchema(schema: ZodType): JsonSchema {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonSchema;
  return simplify(json) as JsonSchema;
}

function parameters(schema: ZodType | undefined, location: Parameter["in"]): Parameter[] {
  if (!schema) return [];
  const json = toJsonSchema(schema);
  const required = new Set(json.required ?? []);
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: location,
    required: location === "path" || required.has(name),
    schema: property,
  }));
}

const ERROR = { content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };

function operation(route: RouteInfo): OpenApiOperation {
  const tag = route.url.split("/").filter(Boolean)[0] ?? "root";
  const hasParams = route.url.includes(":");
  const validated = Boolean(route.schema.params || route.schema.querystring || route.schema.body);
  const responses: OpenApiOperation["responses"] = { "2XX": { description: "OK" } };
  if (validated) responses["400"] = { description: "VALIDATION_ERROR", ...ERROR };
  if (!route.public) responses["401"] = { description: "UNAUTHORIZED", ...ERROR };
  if (route.permissions.length) responses["403"] = { description: "FORBIDDEN", ...ERROR };
  if (hasParams) responses["404"] = { description: "NOT_FOUND", ...ERROR };

  return {
    operationId: operationId(route.method, route.url),
    tags: [tag],
    parameters: [...parameters(route.schema.params, "path"), ...parameters(route.schema.querystring, "query")],
    ...(route.schema.body && {
      requestBody: { required: true, content: { "application/json": { schema: toJsonSchema(route.schema.body) } } },
    }),
    security: route.public ? [] : [{ internalToken: [] }],
    responses,
    "x-permissions": route.permissions,
    "x-service-token": route.serviceToken,
  };
}

function readPackage(): { name: string; version: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> } {
  // src/modules/docs (ou dist/modules/docs) → backend/package.json
  return JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
}

/**
 * Documentação gerada a partir do próprio código: as rotas (com os esquemas zod e as permissões),
 * o modelo do Prisma e o package.json. Não há dados próprios, por isso não há repository.
 */
export class DocsService {
  private openApiCache: OpenApiDocument | null = null;
  private factsCache: ArchitectureFacts | null = null;

  constructor(
    private readonly routes: readonly RouteInfo[],
    private readonly version: string,
  ) {}

  openApi(): OpenApiDocument {
    if (this.openApiCache) return this.openApiCache;
    const paths: OpenApiDocument["paths"] = {};
    const sorted = [...this.routes].sort((a, b) => a.url.localeCompare(b.url) || a.method.localeCompare(b.method));
    for (const route of sorted) {
      const path = route.url.replace(/:([A-Za-z0-9_]+)/g, "{$1}").replace(/(.)\/$/, "$1");
      (paths[path] ??= {})[route.method.toLowerCase()] = operation(route);
    }
    const tags = [...new Set(sorted.map((route) => route.url.split("/").filter(Boolean)[0] ?? "root"))]
      .sort()
      .map((name) => ({ name }));

    this.openApiCache = {
      openapi: "3.1.0",
      info: {
        title: "DBA Hub API",
        version: this.version,
        description: "API interna do DBA Hub. O browser usa-a através do proxy do Next.js (/api/proxy).",
      },
      servers: [{ url: "/api/proxy", description: "Proxy autenticado do Next.js" }],
      tags,
      paths,
      components: {
        securitySchemes: {
          internalToken: {
            type: "apiKey",
            in: "header",
            name: "X-Internal-Token",
            description: "HMAC-SHA256 assinado pelo servidor Next.js com o id do utilizador da sessão (válido 60 s).",
          },
        },
        schemas: {
          Error: {
            type: "object",
            required: ["error"],
            properties: {
              error: {
                type: "object",
                required: ["code", "message"],
                properties: { code: { type: "string" }, message: { type: "string" }, details: {} },
              },
            },
          },
        },
      },
    };
    return this.openApiCache;
  }

  architecture(): ArchitectureFacts {
    if (this.factsCache) return this.factsCache;
    const pkg = readPackage();
    const { models, enums } = Prisma.dmmf.datamodel;
    this.factsCache = {
      backend: {
        name: pkg.name,
        version: pkg.version,
        node: process.version,
        dependencies: pkg.dependencies ?? {},
        devDependencies: pkg.devDependencies ?? {},
      },
      models: models.map((model) => ({
        name: model.name,
        table: model.dbName ?? model.name,
        documentation: model.documentation ?? null,
        fields: model.fields.map((field) => ({
          name: field.name,
          column: field.dbName ?? field.name,
          type: field.type,
          kind: field.kind,
          list: field.isList,
          required: field.isRequired,
          id: field.isId,
          unique: field.isUnique,
          hasDefault: field.hasDefaultValue,
        })),
      })),
      enums: enums.map((item) => ({ name: item.name, values: item.values.map((value) => value.name) })),
      modules: MODULES.map((key) => ({ key, actions: actionsOf(key) })),
      routes: this.routes.length,
    };
    return this.factsCache;
  }
}
