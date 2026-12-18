import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { Errors } from "../../../lib/errors.js";
import { requireActor } from "../../../plugins/auth.js";
import type { AuditService } from "../../audit/audit.service.js";
import type { AuthService } from "../auth.service.js";

const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

/** IP do browser, enviado pelo servidor Next (o pedido chega sempre do Next, autenticado pelo token interno). */
export const CLIENT_IP_HEADER = "x-client-ip";

interface AuthRoutesOptions {
  service: AuthService;
  audit: AuditService;
  loginRateLimit: { max: number; timeWindow: string | number };
}

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (app, { service, audit, loginRateLimit }) => {
  // Chamado pelo Auth.js (servidor Next) com um token de serviço (sub = null).
  // Limite de tentativas por e-mail + IP contra ataques de força bruta (429 TOO_MANY_ATTEMPTS).
  app.post(
    "/login",
    {
      schema: { body: loginBody },
      config: {
        allowServiceToken: true,
        rateLimit: {
          ...loginRateLimit,
          hook: "preHandler",
          keyGenerator: (request) => {
            const ip = request.headers[CLIENT_IP_HEADER];
            const email = (request.body as { email?: string } | undefined)?.email ?? "";
            return `login|${typeof ip === "string" && ip ? ip : request.ip}|${email}`;
          },
          onExceeded: (request, key) => request.log.warn({ key }, "Demasiadas tentativas de login"),
          errorResponseBuilder: (_request, context) =>
            Errors.tooManyRequests("TOO_MANY_ATTEMPTS", { retryAfterSeconds: Math.ceil(context.ttl / 1000) }),
        },
      },
    },
    async (request) => {
      const user = await service.login(request.body.email, request.body.password);
      await audit.login(user);
      return { user };
    },
  );

  // Dados atualizados do utilizador da sessão (as permissões podem ter mudado desde o login).
  app.get("/me", async (request) => {
    const actor = requireActor(request);
    return { user: await service.getSessionUser(actor.userId) };
  });
};
