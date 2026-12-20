import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requirePermission } from "../../../plugins/auth.js";
import { USER_SORT_FIELDS } from "../users.repository.js";
import type { UserService } from "../users.service.js";

const passwordSchema = z.string().min(8).max(128);
const nameSchema = z.string().trim().min(1).max(150);
const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .nullable()
  .transform((value) => value || null);

const fields = z.object({
  name: nameSchema,
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  phone: phoneSchema,
  photoId: z.uuid().nullable(),
  profileId: z.uuid(),
  active: z.boolean(),
});
const createBody = fields.extend({
  phone: phoneSchema.default(null),
  photoId: z.uuid().nullable().default(null),
  active: z.boolean().default(true),
  password: passwordSchema,
});
const updateBody = nonEmptyPatch(fields);
const listQuery = listQuerySchema(USER_SORT_FIELDS).extend({ profileId: z.uuid().optional() });

export const userRoutes: FastifyPluginAsyncZod<{ service: UserService }> = async (app, { service }) => {
  app.get(
    "/",
    { schema: { querystring: listQuery }, preHandler: requirePermission("users", "view") },
    async (request) => service.list(request.query),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("users", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("users", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("users", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("users", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );

  app.post(
    "/:id/password",
    {
      schema: { params: idParams, body: z.object({ password: passwordSchema }) },
      preHandler: requirePermission("users", "edit"),
    },
    async (request, reply) => {
      await service.resetPassword(requireActor(request), request.params.id, request.body.password);
      return reply.status(204).send();
    },
  );
};

/** "O meu perfil": qualquer utilizador autenticado, sobre si próprio. */
export const accountRoutes: FastifyPluginAsyncZod<{ service: UserService }> = async (app, { service }) => {
  app.get("/", async (request) => service.getAccount(requireActor(request)));

  app.patch(
    "/",
    { schema: { body: nonEmptyPatch(z.object({ name: nameSchema, phone: phoneSchema, photoId: z.uuid().nullable() })) } },
    async (request) => service.updateAccount(requireActor(request), request.body),
  );

  app.post(
    "/password",
    { schema: { body: z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }) } },
    async (request, reply) => {
      await service.changeOwnPassword(requireActor(request), request.body.currentPassword, request.body.newPassword);
      return reply.status(204).send();
    },
  );
};
