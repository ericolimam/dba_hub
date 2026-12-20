import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { listQuerySchema } from "../../../lib/pagination.js";
import { requirePermission } from "../../../plugins/auth.js";
import { MODULES } from "../../../shared/modules.js";
import { AUDIT_ACTIONS, AUDIT_SORT_FIELDS } from "../audit.repository.js";
import type { AuditService } from "../audit.service.js";

/** Períodos rápidos do filtro: registos das últimas N horas. */
const PERIOD_HOURS = { "24h": 24, "7d": 24 * 7, "30d": 24 * 30, "90d": 24 * 90 } as const;
const PERIODS = Object.keys(PERIOD_HOURS) as [keyof typeof PERIOD_HOURS, ...(keyof typeof PERIOD_HOURS)[]];

const listQuery = listQuerySchema(AUDIT_SORT_FIELDS)
  .omit({ active: true })
  .extend({
    module: z.enum([...MODULES, "auth"]).optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    userId: z.uuid().optional(),
    period: z.enum(PERIODS).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  });

/** Consulta da auditoria (só leitura: os registos são criados pelos services). */
export const auditRoutes: FastifyPluginAsyncZod<{ service: AuditService; now: () => Date }> = async (
  app,
  { service, now },
) => {
  const canView = requirePermission("audit", "view");

  app.get("/", { schema: { querystring: listQuery }, preHandler: canView }, async (request) => {
    const { period, from, ...params } = request.query;
    const since = period ? new Date(now().getTime() - PERIOD_HOURS[period] * 3_600_000) : undefined;
    // Com período e data inicial, vale a mais recente
    const start = since && from ? new Date(Math.max(since.getTime(), from.getTime())) : (since ?? from);
    return service.list({ ...params, from: start });
  });

  app.get("/users", { preHandler: canView }, async () => ({ data: await service.users() }));
};
