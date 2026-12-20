import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireActor, requireAnyPermission } from "../../../plugins/auth.js";
import type { DashboardService } from "../dashboard.service.js";

export const dashboardRoutes: FastifyPluginAsyncZod<{ service: DashboardService }> = async (app, { service }) => {
  // Cada secção só vem preenchida se o perfil puder ver o módulo
  app.get("/", { preHandler: requireAnyPermission("databases.view", "servers.view") }, async (request) =>
    service.stats(requireActor(request)),
  );
};
