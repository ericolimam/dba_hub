import type { FastifyInstance } from "fastify";
import type { ZodType } from "zod";
import { guardPermissions } from "../../plugins/auth.js";
import type { Permission } from "../../shared/modules.js";

/** Rota registada no Fastify, tal como a documentação da API a descreve. */
export interface RouteInfo {
  method: string;
  url: string;
  schema: { params?: ZodType; querystring?: ZodType; body?: ZodType };
  /** Permissões aceites (basta uma); [] = qualquer utilizador autenticado. */
  permissions: Permission[];
  /** Sem X-Internal-Token (ex.: /health). */
  public: boolean;
  /** Aceita o token de serviço do Next.js, sem utilizador (ex.: o login). */
  serviceToken: boolean;
}

const DOCUMENTED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

/**
 * Regista as rotas à medida que são criadas (hook onRoute). Chamar antes de registar os módulos.
 * Devolve a lista, que fica completa quando a aplicação está pronta.
 */
export function collectRoutes(app: FastifyInstance): RouteInfo[] {
  const routes: RouteInfo[] = [];
  app.addHook("onRoute", (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    const config = (route.config ?? {}) as { public?: boolean; allowServiceToken?: boolean };
    const schema = (route.schema ?? {}) as RouteInfo["schema"];
    for (const method of methods) {
      // O Fastify cria um HEAD para cada GET: não é documentado à parte
      if (!DOCUMENTED_METHODS.has(method)) continue;
      routes.push({
        method,
        url: route.url,
        schema: { params: schema.params, querystring: schema.querystring, body: schema.body },
        permissions: guardPermissions(route.preHandler),
        public: config.public === true,
        serviceToken: config.allowServiceToken === true,
      });
    }
  });
  return routes;
}

const camel = (value: string) => value.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/**
 * Identificador estável da operação, a partir do método e do caminho:
 * GET /databases → "databases.get"; PATCH /databases/:id/dbms-versions/:entryId → "databases.dbmsVersions.patchOne".
 * O frontend traduz o resumo de cada operação por este identificador (apiDocs.operations).
 */
export function operationId(method: string, url: string) {
  const segments = url.split("/").filter(Boolean);
  const names = segments.filter((segment) => !segment.startsWith(":")).map(camel);
  const one = segments.at(-1)?.startsWith(":") ? "One" : "";
  return [...(names.length ? names : ["root"]), `${method.toLowerCase()}${one}`].join(".");
}
