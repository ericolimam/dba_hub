import fp from "fastify-plugin";
import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { Errors } from "../lib/errors.js";
import { INTERNAL_TOKEN_HEADER, verifyInternalToken } from "../lib/internal-token.js";
import type { Actor, AuthService } from "../modules/auth/auth.service.js";
import type { ModuleKey, Permission, PermissionAction } from "../shared/modules.js";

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

/**
 * preHandler de permissões. Guarda as permissões aceites em `permissions` (basta uma),
 * para a documentação da API (modules/docs) as mostrar em cada rota.
 */
export type PermissionGuard = preHandlerAsyncHookHandler & { permissions: readonly Permission[] };

/** preHandler: exige a permissão `módulo.ação` (ex.: requirePermission("servers", "edit")). */
export function requirePermission(module: ModuleKey, action: PermissionAction): PermissionGuard {
  return requireAnyPermission(`${module}.${action}`);
}

/** preHandler: exige pelo menos uma das permissões (ex.: lista de perfis para o formulário de utilizadores). */
export function requireAnyPermission(...permissions: Permission[]): PermissionGuard {
  const guard: preHandlerAsyncHookHandler = async (request) => {
    const actor = requireActor(request);
    if (!permissions.some((permission) => actor.permissions.has(permission))) throw Errors.forbidden("FORBIDDEN");
  };
  return Object.assign(guard, { permissions });
}

/** Permissões exigidas por um preHandler (ou lista de preHandlers) de uma rota; [] se não houver guarda. */
export function guardPermissions(preHandler: unknown): Permission[] {
  const handlers = Array.isArray(preHandler) ? preHandler : preHandler ? [preHandler] : [];
  return handlers.flatMap((handler) =>
    typeof handler === "function" && "permissions" in handler ? [...(handler as PermissionGuard).permissions] : [],
  );
}

export function requireActor(request: FastifyRequest): Actor {
  if (!request.actor) throw Errors.unauthorized("SESSION_REQUIRED");
  return request.actor;
}
