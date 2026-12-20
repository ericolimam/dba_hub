import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireActor } from "../../../plugins/auth.js";
import type { PreferenceValue } from "../preferences.repository.js";
import type { PreferenceService } from "../preferences.service.js";

/** Tamanho máximo do valor serializado (bytes aproximados). */
const MAX_VALUE_LENGTH = 16_000;

const saveBody = z.object({
  // Ex.: "table:/servers"
  key: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9:/._-]+$/),
  value: z
    .json()
    .refine((value) => JSON.stringify(value).length <= MAX_VALUE_LENGTH, { message: "Valor demasiado grande" }),
});

export const preferenceRoutes: FastifyPluginAsyncZod<{ service: PreferenceService }> = async (app, { service }) => {
  // Só as do próprio utilizador: não há permissão de módulo nem auditoria
  app.get("/", async (request) => ({ data: await service.list(requireActor(request)) }));

  app.put("/", { schema: { body: saveBody } }, async (request, reply) => {
    await service.save(requireActor(request), request.body.key, request.body.value as PreferenceValue | null);
    return reply.status(204).send();
  });
};
