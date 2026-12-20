import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { hexColorSchema, idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { ENVIRONMENT_SORT_FIELDS } from "../environments.repository.js";
import type { EnvironmentService } from "../environments.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  color: hexColorSchema,
  active: z.boolean(),
});
const createBody = fields.extend({ active: z.boolean().default(true) });
const updateBody = nonEmptyPatch(fields);

export const environmentRoutes: FastifyPluginAsyncZod<{ service: EnvironmentService }> = async (app, { service }) => {
  app.get(
    "/",
    {
      schema: { querystring: listQuerySchema(ENVIRONMENT_SORT_FIELDS) },
      preHandler: requirePermission("environments", "view"),
    },
    async (request) => service.list(request.query),
  );

  // Para o select do formulário de servidores
  app.get(
    "/options",
    { preHandler: requireAnyPermission("environments.view", "servers.view", "databases.view") },
    async () => ({ data: await service.options() }),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("environments", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("environments", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("environments", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("environments", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
