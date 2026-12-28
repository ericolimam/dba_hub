import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { idParams, nonEmptyPatch } from "../../../lib/validation.js";
import { requireActor, requirePermission } from "../../../plugins/auth.js";
import { DATABASE_SORT_FIELDS } from "../databases.repository.js";
import type { DatabaseService } from "../databases.service.js";

/** Texto opcional: vazio passa a null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null);

/** Data AAAA-MM-DD (sem hora), opcional. */
const optionalDate = z.iso
  .date()
  .nullable()
  .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : null));

const fields = z.object({
  name: z.string().trim().min(1).max(100),
  serverId: z.uuid(),
  dbmsId: z.uuid(),
  description: optionalText(2000),
  isBackup: z.boolean(),
  isReplica: z.boolean(),
  active: z.boolean(),
});
const createBody = fields.extend({
  description: optionalText(2000).default(null),
  isBackup: z.boolean().default(false),
  isReplica: z.boolean().default(false),
  active: z.boolean().default(true),
});
const listQuery = listQuerySchema(DATABASE_SORT_FIELDS).extend({
  serverId: z.uuid().optional(),
  environmentId: z.uuid().optional(),
  dbmsId: z.uuid().optional(),
  serviceId: z.uuid().optional(),
  backup: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  replica: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

// Exportação: os mesmos filtros e ordem da lista, sem paginação
const exportQuery = listQuery.omit({ limit: true, offset: true });

const dbmsVersionFields = z.object({
  version: z.string().trim().min(1).max(50),
  appliedAt: optionalDate,
  notes: optionalText(500),
  isCurrent: z.boolean(),
});
const dbmsVersionCreate = dbmsVersionFields.extend({
  appliedAt: optionalDate.default(null),
  notes: optionalText(500).default(null),
  isCurrent: z.boolean().default(false),
});

const osVersionFields = z.object({
  operatingSystemId: z.uuid(),
  appliedAt: optionalDate,
  notes: optionalText(500),
  isCurrent: z.boolean(),
});
const osVersionCreate = osVersionFields.extend({
  appliedAt: optionalDate.default(null),
  notes: optionalText(500).default(null),
  isCurrent: z.boolean().default(false),
});

const hostedDatabaseFields = z.object({
  name: z.string().trim().min(1).max(128),
  notes: optionalText(500),
  // Aplicações que usam a base de dados (repetidas são ignoradas)
  applicationIds: z
    .array(z.uuid())
    .max(100)
    .transform((ids) => [...new Set(ids)]),
});
const hostedDatabaseCreate = hostedDatabaseFields.extend({
  notes: optionalText(500).default(null),
  applicationIds: hostedDatabaseFields.shape.applicationIds.default([]),
});

const serviceCreate = z.object({ serviceId: z.uuid(), notes: optionalText(500).default(null) });
const serviceUpdate = z.object({ notes: optionalText(500) });

const entryParams = z.object({ id: z.uuid(), entryId: z.uuid() });
const serviceParams = z.object({ id: z.uuid(), serviceId: z.uuid() });

export const databaseRoutes: FastifyPluginAsyncZod<{ service: DatabaseService }> = async (app, { service }) => {
  const can = (action: "view" | "create" | "edit" | "delete") => requirePermission("databases", action);

  app.get("/", { schema: { querystring: listQuery }, preHandler: can("view") }, async (request) =>
    service.list(request.query),
  );

  app.get("/export", { schema: { querystring: exportQuery }, preHandler: can("view") }, async (request) =>
    service.export(request.query),
  );

  app.get("/:id", { schema: { params: idParams }, preHandler: can("view") }, async (request) =>
    service.get(request.params.id),
  );

  app.post("/", { schema: { body: createBody }, preHandler: can("create") }, async (request, reply) =>
    reply.status(201).send(await service.create(requireActor(request), request.body)),
  );

  app.patch(
    "/:id",
    { schema: { params: idParams, body: nonEmptyPatch(fields) }, preHandler: can("edit") },
    async (request) => service.update(requireActor(request), request.params.id, request.body),
  );

  app.delete("/:id", { schema: { params: idParams }, preHandler: can("delete") }, async (request, reply) => {
    await service.remove(requireActor(request), request.params.id);
    return reply.status(204).send();
  });

  // ---- Histórico de versões do SGBD ----

  app.get("/:id/dbms-versions", { schema: { params: idParams }, preHandler: can("view") }, async (request) => ({
    data: await service.dbmsVersions(request.params.id),
  }));

  app.post(
    "/:id/dbms-versions",
    { schema: { params: idParams, body: dbmsVersionCreate }, preHandler: can("edit") },
    async (request, reply) =>
      reply.status(201).send(await service.addDbmsVersion(requireActor(request), request.params.id, request.body)),
  );

  app.patch(
    "/:id/dbms-versions/:entryId",
    { schema: { params: entryParams, body: nonEmptyPatch(dbmsVersionFields) }, preHandler: can("edit") },
    async (request) =>
      service.updateDbmsVersion(requireActor(request), request.params.id, request.params.entryId, request.body),
  );

  app.delete(
    "/:id/dbms-versions/:entryId",
    { schema: { params: entryParams }, preHandler: can("edit") },
    async (request, reply) => {
      await service.removeDbmsVersion(requireActor(request), request.params.id, request.params.entryId);
      return reply.status(204).send();
    },
  );

  // ---- Histórico de versões do SO ----

  app.get("/:id/os-versions", { schema: { params: idParams }, preHandler: can("view") }, async (request) => ({
    data: await service.osVersions(request.params.id),
  }));

  app.post(
    "/:id/os-versions",
    { schema: { params: idParams, body: osVersionCreate }, preHandler: can("edit") },
    async (request, reply) =>
      reply.status(201).send(await service.addOsVersion(requireActor(request), request.params.id, request.body)),
  );

  app.patch(
    "/:id/os-versions/:entryId",
    { schema: { params: entryParams, body: nonEmptyPatch(osVersionFields) }, preHandler: can("edit") },
    async (request) =>
      service.updateOsVersion(requireActor(request), request.params.id, request.params.entryId, request.body),
  );

  app.delete(
    "/:id/os-versions/:entryId",
    { schema: { params: entryParams }, preHandler: can("edit") },
    async (request, reply) => {
      await service.removeOsVersion(requireActor(request), request.params.id, request.params.entryId);
      return reply.status(204).send();
    },
  );

  // ---- Bases de dados da instância ----

  app.get("/:id/hosted-databases", { schema: { params: idParams }, preHandler: can("view") }, async (request) => ({
    data: await service.hostedDatabases(request.params.id),
  }));

  app.post(
    "/:id/hosted-databases",
    { schema: { params: idParams, body: hostedDatabaseCreate }, preHandler: can("edit") },
    async (request, reply) =>
      reply.status(201).send(await service.addHostedDatabase(requireActor(request), request.params.id, request.body)),
  );

  app.patch(
    "/:id/hosted-databases/:entryId",
    { schema: { params: entryParams, body: nonEmptyPatch(hostedDatabaseFields) }, preHandler: can("edit") },
    async (request) =>
      service.updateHostedDatabase(requireActor(request), request.params.id, request.params.entryId, request.body),
  );

  app.delete(
    "/:id/hosted-databases/:entryId",
    { schema: { params: entryParams }, preHandler: can("edit") },
    async (request, reply) => {
      await service.removeHostedDatabase(requireActor(request), request.params.id, request.params.entryId);
      return reply.status(204).send();
    },
  );

  // ---- Serviços associados ----

  app.get("/:id/services", { schema: { params: idParams }, preHandler: can("view") }, async (request) => ({
    data: await service.services(request.params.id),
  }));

  app.post(
    "/:id/services",
    { schema: { params: idParams, body: serviceCreate }, preHandler: can("edit") },
    async (request, reply) =>
      reply
        .status(201)
        .send(
          await service.addService(requireActor(request), request.params.id, request.body.serviceId, request.body.notes),
        ),
  );

  app.patch(
    "/:id/services/:serviceId",
    { schema: { params: serviceParams, body: serviceUpdate }, preHandler: can("edit") },
    async (request) =>
      service.updateService(requireActor(request), request.params.id, request.params.serviceId, request.body.notes),
  );

  app.delete(
    "/:id/services/:serviceId",
    { schema: { params: serviceParams }, preHandler: can("edit") },
    async (request, reply) => {
      await service.removeService(requireActor(request), request.params.id, request.params.serviceId);
      return reply.status(204).send();
    },
  );
};
