import Fastify, { type FastifyServerOptions } from "fastify";
import sensible from "@fastify/sensible";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { authPlugin } from "./plugins/auth.js";
import { errorHandlerPlugin } from "./plugins/error-handler.js";
import type { AuditRepository } from "./modules/audit/audit.repository.js";
import { AuditService } from "./modules/audit/audit.service.js";
import type { AuthRepository } from "./modules/auth/auth.repository.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { authRoutes } from "./modules/auth/routes/index.js";
import type { ImageRepository } from "./modules/images/images.repository.js";
import { ImageService, MAX_IMAGE_BYTES } from "./modules/images/images.service.js";
import { imageRoutes } from "./modules/images/routes/index.js";
import type { VendorRepository } from "./modules/vendors/vendors.repository.js";
import { VendorService } from "./modules/vendors/vendors.service.js";
import { vendorRoutes } from "./modules/vendors/routes/index.js";

/**
 * Repositories e serviços externos. Em produção: Prisma (ver container.ts). Nos testes: InMemory.
 * Cada módulo novo acrescenta aqui o seu repository.
 */
export interface AppDeps {
  authRepository: AuthRepository;
  auditRepository: AuditRepository;
  imageRepository: ImageRepository;
  vendorRepository: VendorRepository;
  /** Relógio (substituível nos testes). */
  now?: () => Date;
  checkDatabase: () => Promise<void>;
  onClose?: () => Promise<void>;
}

export interface AppConfig {
  internalTokenSecret: string;
  logger?: FastifyServerOptions["logger"];
  /** Tentativas de login por e-mail + IP numa janela (por omissão: 10 em 15 minutos). */
  loginRateLimit?: { max: number; timeWindow: string | number };
}

export const APP_VERSION = "0.1.0";

export function buildApp(deps: AppDeps, config: AppConfig) {
  const app = Fastify({ logger: config.logger ?? false, bodyLimit: 1024 * 1024 }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const now = deps.now ?? (() => new Date());
  const authService = new AuthService(deps.authRepository, now);
  const auditService = new AuditService(deps.auditRepository);
  const imageService = new ImageService(deps.imageRepository);

  app.register(sensible);
  app.register(errorHandlerPlugin);
  // Cabeçalhos de segurança (a API só é chamada pelo servidor Next, mas não custa nada).
  app.register(helmet, { crossOriginResourcePolicy: { policy: "same-site" } });
  // Só as rotas com config.rateLimit (o login) têm limite.
  app.register(rateLimit, { global: false });
  app.register(authPlugin, { secret: config.internalTokenSecret, authService });
  app.register(multipart, { limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 5 } });

  app.get("/health", { config: { public: true } }, async (_request, reply) => {
    try {
      await deps.checkDatabase();
      return { status: "ok", version: APP_VERSION, database: "up" };
    } catch (error) {
      app.log.error(error, "Falha na ligação à base de dados");
      return reply.status(503).send({ status: "error", version: APP_VERSION, database: "down" });
    }
  });

  app.register(authRoutes, {
    prefix: "/auth",
    service: authService,
    audit: auditService,
    loginRateLimit: config.loginRateLimit ?? { max: 10, timeWindow: "15 minutes" },
  });
  app.register(imageRoutes, { prefix: "/images", service: imageService });
  app.register(vendorRoutes, {
    prefix: "/vendors",
    service: new VendorService(deps.vendorRepository, imageService, auditService),
  });

  if (deps.onClose) app.addHook("onClose", deps.onClose);

  return app;
}

export type App = ReturnType<typeof buildApp>;
