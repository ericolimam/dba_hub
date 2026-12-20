import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, ipAddressSchema, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { INFRA_TYPES, SERVER_SORT_FIELDS } from "../servers.repository.js";
import type { ServerService } from "../servers.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  ipAddress: ipAddressSchema,
  environmentId: z.uuid(),
  operatingSystemId: z.uuid(),
  cpuCount: z.int().min(1).max(1024),
  coresPerSocket: z.int().min(1).max(1024),
  infraType: z.enum(INFRA_TYPES),
  active: z.boolean(),
});
const createBody = fields.extend({ active: z.boolean().default(true) });
const updateBody = nonEmptyPatch(fields);
const listQuery = listQuerySchema(SERVER_SORT_FIELDS).extend({
  environmentId: z.uuid().optional(),
  operatingSystemId: z.uuid().optional(),
  infraType: z.enum(INFRA_TYPES).optional(),
});

export const serverRoutes: FastifyPluginAsyncZod<{ service: ServerService }> = async (app, { service }) => {
  const can = (action: "view" | "create" | "edit" | "delete") => requirePermission("servers", action);

  app.get("/", { schema: { querystring: listQuery }, preHandler: can("view") }, async (request) =>
    service.list(request.query),
  );

  // Para o select de servidor dos bancos de dados
  app.get("/options", { preHandler: requireAnyPermission("servers.view", "databases.view") }, async () => ({
    data: await service.options(),
  }));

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
