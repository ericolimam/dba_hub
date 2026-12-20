import { env } from "./env.js";
import { buildApp } from "./app.js";
import { createPrismaDeps } from "./container.js";
import { prisma } from "./lib/prisma.js";

const app = buildApp(createPrismaDeps(prisma), {
  internalTokenSecret: env.INTERNAL_TOKEN_SECRET,
  loginRateLimit: { max: env.LOGIN_RATE_LIMIT_MAX, timeWindow: "15 minutes" },
  logger:
    env.NODE_ENV === "development"
      ? { transport: { target: "pino-pretty", options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" } } }
      : true,
});

try {
  await app.listen({ port: env.PORT, host: env.HOST });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
