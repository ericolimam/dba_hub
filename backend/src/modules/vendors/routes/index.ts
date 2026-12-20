import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requireAnyPermission, requirePermission } from "../../../plugins/auth.js";
import { VENDOR_SORT_FIELDS } from "../vendors.repository.js";
import type { VendorService } from "../vendors.service.js";

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  logoId: z.uuid().nullable(),
  active: z.boolean(),
});
const createBody = fields.extend({ logoId: z.uuid().nullable().default(null), active: z.boolean().default(true) });
const updateBody = nonEmptyPatch(fields);

export const vendorRoutes: FastifyPluginAsyncZod<{ service: VendorService }> = async (app, { service }) => {
  app.get(
    "/",
    { schema: { querystring: listQuerySchema(VENDOR_SORT_FIELDS) }, preHandler: requirePermission("vendors", "view") },
    async (request) => service.list(request.query),
  );

  // Para os selects de Sistemas operacionais e SGBD
  app.get(
    "/options",
    { preHandler: requireAnyPermission("vendors.view", "operatingSystems.view", "dbms.view") },
    async () => ({ data: await service.options() }),
  );

  app.get(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("vendors", "view") },
    async (request) => service.get(request.params.id),
  );

  app.post(
    "/",
    { schema: { body: createBody }, preHandler: requirePermission("vendors", "create") },
    async (request, reply) => reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: updateBody }, preHandler: requirePermission("vendors", "edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete(
    "/:id",
    { schema: { params: idParams }, preHandler: requirePermission("vendors", "delete") },
    async (request, reply) => {
      await service.remove(requireActor(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
