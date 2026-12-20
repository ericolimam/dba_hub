import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { OPERATING_SYSTEM_SORT_FIELDS } from "../operating-systems.repository.js";
import type { OperatingSystemService } from "../operating-systems.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  version: z.string().trim().min(1).max(50),
  vendorId: z.uuid(),
  logoId: z.uuid().nullable(),
  active: z.boolean(),
});
const createBody = fields.extend({ logoId: z.uuid().nullable().default(null), active: z.boolean().default(true) });
const updateBody = nonEmptyPatch(fields);
const listQuery = listQuerySchema(OPERATING_SYSTEM_SORT_FIELDS).extend({ vendorId: z.uuid().optional() });

export const operatingSystemRoutes: FastifyPluginAsyncZod<{ service: OperatingSystemService }> = async (
  app,
  { service },
) => {
  const can = (action: "view" | "create" | "edit" | "delete") => requirePermission("operatingSystems", action);

  app.get("/", { schema: { querystring: listQuery }, preHandler: can("view") }, async (request) =>
    service.list(request.query),
  );

  // Para os selects de servidores e do histórico de SO dos bancos de dados
  app.get(
    "/options",
    { preHandler: requireAnyPermission("operatingSystems.view", "servers.view", "databases.view") },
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
