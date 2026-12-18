import fp from "fastify-plugin";
import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { Errors } from "../lib/errors.js";
import { INTERNAL_TOKEN_HEADER, verifyInternalToken } from "../lib/internal-token.js";
import type { Actor, AuthService } from "../modules/auth/auth.service.js";
import type { ModuleKey, PermissionAction } from "../shared/modules.js";

export interface AuthPluginOptions {
  secret: string;
  authService: AuthService;
}

/**
 * Valida o X-Internal-Token em todos os pedidos (exceto rotas `config.public`)
 * e preenche `request.actor` com o utilizador e as suas permissões.
 *
 * O browser nunca chega aqui diretamente: só o servidor Next.js conhece o segredo.
 */
export const authPlugin = fp<AuthPluginOptions>(
  async (app, { secret, authService }) => {
    app.decorateRequest("actor", null);

    app.addHook("onRequest", async (request) => {
      const config = request.routeOptions.config;
      if (config.public) return;

      const header = request.headers[INTERNAL_TOKEN_HEADER];
      if (typeof header !== "string" || header.length === 0) throw Errors.unauthorized("INTERNAL_TOKEN_MISSING");

      const result = verifyInternalToken(header, secret);
      if (!result.ok) throw Errors.unauthorized("INTERNAL_TOKEN_INVALID");

      const { sub } = result.payload;
      if (sub === null) {
        if (!config.allowServiceToken) throw Errors.unauthorized("SESSION_REQUIRED");
        return;
      }

      const actor = await authService.resolveActor(sub);
      if (!actor) throw Errors.unauthorized("SESSION_INVALID");
      request.actor = actor;
    });
  },
  { name: "auth" },
);

/** preHandler: exige a permissão `módulo.ação` (ex.: requirePermission("servers", "edit")). */
export function requirePermission(module: ModuleKey, action: PermissionAction): preHandlerAsyncHookHandler {
  return async (request) => {
    const actor = requireActor(request);
    if (!actor.permissions.has(`${module}.${action}`)) throw Errors.forbidden("FORBIDDEN");
  };
}

export function requireActor(request: FastifyRequest): Actor {
  if (!request.actor) throw Errors.unauthorized("SESSION_REQUIRED");
  return request.actor;
}
