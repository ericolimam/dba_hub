import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { MODULES } from "../../../shared/modules.js";
import { PROFILE_SORT_FIELDS } from "../profiles.repository.js";
import type { ProfileService } from "../profiles.service.js";

const permissionRow = z.object({
  module: z.enum(MODULES),
  canView: z.boolean(),
  canCreate: z.boolean(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
});

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .transform((value) => value || null),
  permissions: z.array(permissionRow).max(MODULES.length * 2),
  active: z.boolean(),
});
const createBody = fields.extend({
  description: fields.shape.description.default(null),
  permissions: fields.shape.permissions.default([]),
  active: z.boolean().default(true),
});
const updateBody = nonEmptyPatch(fields);

export const profileRoutes: FastifyPluginAsyncZod<{ service: ProfileService }> = async (app, { service }) => {
  app.get(
    "/",
    { schema: { querystring: listQuerySchema(PROFILE_SORT_FIELDS) }, preHandler: requirePermission("profiles", "view") },
    async (request) => service.list(request.query),
  );

  // Lista curta para o select do formulário de utilizadores (quem vê utilizadores não precisa de ver perfis).
  app.get(
    "/options",
    { preHandler: requireAnyPermission("profiles.view", "users.view") },
    async () => ({ data: await service.options() }),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("profiles", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("profiles", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("profiles", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("profiles", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
