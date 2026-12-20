import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireActor } from "../../../plugins/auth.js";
import type { DocsService } from "../docs.service.js";

/** Documentação técnica: qualquer utilizador autenticado. Só consulta, sem auditoria. */
export const docsRoutes: FastifyPluginAsyncZod<{ service: DocsService }> = async (app, { service }) => {
  app.get("/openapi", async (request) => {
    requireActor(request);
    return service.openApi();
  });

  app.get("/architecture", async (request) => {
    requireActor(request);
    return service.architecture();
  });
};
