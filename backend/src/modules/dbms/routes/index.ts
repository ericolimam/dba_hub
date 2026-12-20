import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { DBMS_SORT_FIELDS } from "../dbms.repository.js";
import type { DbmsService } from "../dbms.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  vendorId: z.uuid().nullable(),
  logoId: z.uuid().nullable(),
  active: z.boolean(),
});
const createBody = fields.extend({
  vendorId: z.uuid().nullable().default(null),
  logoId: z.uuid().nullable().default(null),
  active: z.boolean().default(true),
});
const updateBody = nonEmptyPatch(fields);
const listQuery = listQuerySchema(DBMS_SORT_FIELDS).extend({ vendorId: z.uuid().optional() });

export const dbmsRoutes: FastifyPluginAsyncZod<{ service: DbmsService }> = async (app, { service }) => {
  const can = (action: "view" | "create" | "edit" | "delete") => requirePermission("dbms", action);

  app.get("/", { schema: { querystring: listQuery }, preHandler: can("view") }, async (request) =>
    service.list(request.query),
  );

  // Para o select do formulário de bancos de dados
  app.get(
    "/options",
    { preHandler: requireAnyPermission("dbms.view", "databases.view") },
    async () => ({ data: await service.options() }),
  );

  app.get("/:id", { schema: { params: idParams }, preHandler: can("view") }, async (request) =>
    service.get(request.params.id),
  );

  app.post("/", { schema: { body: createBody }, preHandler: can("create") }, async (request, reply) =>
    reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch("/:id", { schema: { params: idParams, body: updateBody }, preHandler: can("edit") }, async (request) =>
    service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete("/:id", { schema: { params: idParams }, preHandler: can("delete") }, async (request, reply) => {
    await service.remove(requireActor(request), request.params.id);
    return reply.status(204).send();
  });
};
