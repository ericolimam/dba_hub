import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requirePermission } from "../../../plugins/auth.js";
import type { InfrastructureService } from "../infrastructure.service.js";

const querystring = z.object({ serviceId: z.uuid() });

export const infrastructureRoutes: FastifyPluginAsyncZod<{ service: InfrastructureService }> = async (
  app,
  { service },
) => {
  // Só consulta: não regista auditoria
  app.get(
    "/",
    { schema: { querystring }, preHandler: requirePermission("infrastructure", "view") },
    async (request) => service.map(request.query.serviceId),
  );
};
