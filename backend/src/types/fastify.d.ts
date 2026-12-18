import "fastify";
import type { Actor } from "../modules/auth/auth.service.js";

declare module "fastify" {
  interface FastifyRequest {
    /** Utilizador autenticado; null em rotas públicas ou chamadas de serviço. */
    actor: Actor | null;
  }

  interface FastifyContextConfig {
    /** Rota sem X-Internal-Token (ex.: /health). */
    public?: boolean;
    /** Aceita token de serviço (sub = null), como o login chamado pelo Auth.js. */
    allowServiceToken?: boolean;
  }
}
