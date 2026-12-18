import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { Errors } from "../../../lib/errors.js";
import { idParams } from "../../../lib/validation.js";
import { requireActor } from "../../../plugins/auth.js";
import type { ImageService } from "../images.service.js";

export const imageRoutes: FastifyPluginAsyncZod<{ service: ImageService }> = async (app, { service }) => {
  // multipart/form-data com um campo "file". Qualquer utilizador autenticado (ex.: a própria foto);
  // a imagem só fica ligada a um registo quando o formulário é gravado (com as permissões do módulo).
  app.post("/", async (request, reply) => {
    const actor = requireActor(request);
    const file = await request.file();
    if (!file) throw Errors.badRequest("FILE_REQUIRED");
    const buffer = await file.toBuffer();
    return reply.status(201).send(await service.upload(actor, buffer));
  });

  // As imagens nunca mudam (trocar = nova imagem com novo id), por isso podem ficar em cache.
  app.get("/:id", { schema: { params: idParams } }, async (request, reply) => {
    const image = await service.get(request.params.id);
    if (request.headers["if-none-match"] === `"${image.id}"`) return reply.status(304).send();
    return reply
      .header("content-type", image.mimeType)
      .header("content-length", image.size)
      .header("cache-control", "private, max-age=31536000, immutable")
      .header("etag", `"${image.id}"`)
      .header("content-security-policy", "default-src 'none'; sandbox")
      .send(image.data);
  });
};
