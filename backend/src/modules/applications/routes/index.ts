import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { APPLICATION_SORT_FIELDS } from "../applications.repository.js";
import type { ApplicationService } from "../applications.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  // Texto vazio é guardado como null
  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .transform((value) => value || null),
  active: z.boolean(),
});
const createBody = fields.extend({
  description: fields.shape.description.default(null),
  active: z.boolean().default(true),
});
const updateBody = nonEmptyPatch(fields);

export const applicationRoutes: FastifyPluginAsyncZod<{ service: ApplicationService }> = async (app, { service }) => {
  app.get(
    "/",
    {
      schema: { querystring: listQuerySchema(APPLICATION_SORT_FIELDS) },
      preHandler: requirePermission("applications", "view"),
    },
    async (request) => service.list(request.query),
  );

  // Para as aplicações das bases de dados hospedadas e para a infraestrutura
  app.get(
    "/options",
    { preHandler: requireAnyPermission("applications.view", "databases.view", "infrastructure.view") },
    async () => ({ data: await service.options() }),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("applications", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("applications", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("applications", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("applications", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
