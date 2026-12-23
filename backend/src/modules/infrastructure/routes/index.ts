import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requirePermission } from "../../../plugins/auth.js";
import type { InfrastructureService } from "../infrastructure.service.js";

// Um serviço ou uma aplicação (só um dos dois)
const querystring = z
  .object({ serviceId: z.uuid().optional(), applicationId: z.uuid().optional() })
  .refine((query) => Boolean(query.serviceId) !== Boolean(query.applicationId), "Indique serviceId ou applicationId");

export const infrastructureRoutes: FastifyPluginAsyncZod<{ service: InfrastructureService }> = async (
  app,
  { service },
) => {
  // Só consulta: não regista auditoria
  app.get(
    "/",
    { schema: { querystring }, preHandler: requirePermission("infrastructure", "view") },
    async (request) => {
      const { serviceId, applicationId } = request.query;
      return service.map(
        serviceId ? { kind: "service", id: serviceId } : { kind: "application", id: applicationId! },
      );
    },
  );
};
