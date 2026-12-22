import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { idParams } from "../../../lib/validation.js";
import { requireActor, requirePermission } from "../../../plugins/auth.js";
import type { NoteService } from "../notes.service.js";

const noteBody = z.object({ content: z.string().trim().min(1).max(4000) });
const noteParams = z.object({ id: z.uuid(), noteId: z.uuid() });
const seenBody = z.object({ until: z.iso.datetime() });

/** Notas de um banco de dados: /databases/:id/notes. O dono de cada nota é verificado no service. */
export const databaseNoteRoutes: FastifyPluginAsyncZod<{ service: NoteService }> = async (app, { service }) => {
  const preHandler = requirePermission("databases", "view");

  app.get("/:id/notes", { schema: { params: idParams }, preHandler }, async (request) => ({
    data: await service.list(requireActor(request), request.params.id),
  }));

  app.post("/:id/notes", { schema: { params: idParams, body: noteBody }, preHandler }, async (request, reply) =>
    reply.status(201).send(await service.create(requireActor(request), request.params.id, request.body.content)),
  );

  app.patch("/:id/notes/:noteId", { schema: { params: noteParams, body: noteBody }, preHandler }, async (request) =>
    service.update(requireActor(request), request.params.id, request.params.noteId, request.body.content),
  );

  app.delete("/:id/notes/:noteId", { schema: { params: noteParams }, preHandler }, async (request, reply) => {
    await service.remove(requireActor(request), request.params.id, request.params.noteId);
    return reply.status(204).send();
  });
};

/** Sino da barra superior: notas que o próprio utilizador ainda não viu. */
export const notificationRoutes: FastifyPluginAsyncZod<{ service: NoteService }> = async (app, { service }) => {
  const preHandler = requirePermission("databases", "view");

  app.get("/", { preHandler }, async (request) => service.notifications(requireActor(request)));

  app.post("/seen", { schema: { body: seenBody }, preHandler }, async (request, reply) => {
    await service.markSeen(requireActor(request), new Date(request.body.until));
    return reply.status(204).send();
  });
};
