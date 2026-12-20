import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { SERVICE_SORT_FIELDS } from "../services.repository.js";
import type { ServiceService } from "../services.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  active: z.boolean(),
});
const createBody = fields.extend({ active: z.boolean().default(true) });
const updateBody = nonEmptyPatch(fields);

export const serviceRoutes: FastifyPluginAsyncZod<{ service: ServiceService }> = async (app, { service }) => {
  app.get(
    "/",
    {
      schema: { querystring: listQuerySchema(SERVICE_SORT_FIELDS) },
      preHandler: requirePermission("services", "view"),
    },
    async (request) => service.list(request.query),
  );

  // Para a sublista de serviços dos bancos de dados
  app.get(
    "/options",
    { preHandler: requireAnyPermission("services.view", "databases.view", "infrastructure.view") },
    async () => ({ data: await service.options() }),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("services", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("services", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("services", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("services", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
