import fp from "fastify-plugin";
import { Prisma } from "@prisma/client";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { AppError } from "../lib/errors.js";

/**
 * Formato único de erro: { error: { code, message, details? } }.
 * O frontend traduz pelo `code`.
 */
export const errorHandlerPlugin = fp(
  async (app) => {
    app.setErrorHandler((error, request, reply) => {
      if (error instanceof AppError) {
        return reply
          .status(error.statusCode)
          .send({ error: { code: error.code, message: error.message, details: error.details } });
      }

      if (hasZodFastifySchemaValidationErrors(error)) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: "Pedido inválido",
            details: error.validation.map((issue) => ({
              path: issue.instancePath,
              message: issue.message,
              params: issue.params,
            })),
          },
        });
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          return reply
            .status(409)
            .send({ error: { code: "UNIQUE_CONSTRAINT", message: "Registo duplicado", details: error.meta } });
        }
        if (error.code === "P2025") {
          return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Registo não encontrado" } });
        }
        if (error.code === "P2003") {
          return reply
            .status(409)
            .send({ error: { code: "FOREIGN_KEY_CONSTRAINT", message: "Registo em uso por outros dados" } });
        }
      }

      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode && statusCode >= 400 && statusCode < 500) {
        // Erros do próprio Fastify/plugins (ex.: multipart demasiado grande, JSON inválido)
        const code = (error as { code?: string }).code ?? "BAD_REQUEST";
        return reply.status(statusCode).send({ error: { code, message: (error as Error).message } });
      }

      request.log.error(error);
      return reply.status(500).send({ error: { code: "INTERNAL_ERROR", message: "Erro interno" } });
    });

    app.setNotFoundHandler((_request, reply) => {
      reply.status(404).send({ error: { code: "ROUTE_NOT_FOUND", message: "Rota não encontrada" } });
    });
  },
  { name: "error-handler" },
);
