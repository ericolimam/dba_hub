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
import { auditRoutes } from "./modules/audit/routes/index.js";
import type { ProfileRepository } from "./modules/profiles/profiles.repository.js";
import { ProfileService } from "./modules/profiles/profiles.service.js";
import { profileRoutes } from "./modules/profiles/routes/index.js";
import type { UserRepository } from "./modules/users/users.repository.js";
import { UserService } from "./modules/users/users.service.js";
import { accountRoutes, userRoutes } from "./modules/users/routes/index.js";
import type { VendorRepository } from "./modules/vendors/vendors.repository.js";
import type { EnvironmentRepository } from "./modules/environments/environments.repository.js";
import { EnvironmentService } from "./modules/environments/environments.service.js";
import { environmentRoutes } from "./modules/environments/routes/index.js";
import type { ServiceRepository } from "./modules/services/services.repository.js";
import { ServiceService } from "./modules/services/services.service.js";
import { serviceRoutes } from "./modules/services/routes/index.js";
import type { ApplicationRepository } from "./modules/applications/applications.repository.js";
import { ApplicationService } from "./modules/applications/applications.service.js";
import { applicationRoutes } from "./modules/applications/routes/index.js";
import type { OperatingSystemRepository } from "./modules/operating-systems/operating-systems.repository.js";
import { OperatingSystemService } from "./modules/operating-systems/operating-systems.service.js";
import { operatingSystemRoutes } from "./modules/operating-systems/routes/index.js";
import type { DbmsRepository } from "./modules/dbms/dbms.repository.js";
import { DbmsService } from "./modules/dbms/dbms.service.js";
import { dbmsRoutes } from "./modules/dbms/routes/index.js";
import type { ServerRepository } from "./modules/servers/servers.repository.js";
import { ServerService } from "./modules/servers/servers.service.js";
import { serverRoutes } from "./modules/servers/routes/index.js";
import type { DatabaseRepository } from "./modules/databases/databases.repository.js";
import { DatabaseService } from "./modules/databases/databases.service.js";
import { databaseRoutes } from "./modules/databases/routes/index.js";
import type { NoteRepository } from "./modules/notes/notes.repository.js";
import { NoteService } from "./modules/notes/notes.service.js";
import { databaseNoteRoutes, notificationRoutes } from "./modules/notes/routes/index.js";
import type { DashboardRepository } from "./modules/dashboard/dashboard.repository.js";
import { DashboardService } from "./modules/dashboard/dashboard.service.js";
import { dashboardRoutes } from "./modules/dashboard/routes/index.js";
import type { InfrastructureRepository } from "./modules/infrastructure/infrastructure.repository.js";
import { InfrastructureService } from "./modules/infrastructure/infrastructure.service.js";
import { infrastructureRoutes } from "./modules/infrastructure/routes/index.js";
import type { PreferenceRepository } from "./modules/preferences/preferences.repository.js";
import { PreferenceService } from "./modules/preferences/preferences.service.js";
import { preferenceRoutes } from "./modules/preferences/routes/index.js";
import { DocsService } from "./modules/docs/docs.service.js";
import { collectRoutes } from "./modules/docs/route-catalog.js";
import { docsRoutes } from "./modules/docs/routes/index.js";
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
  profileRepository: ProfileRepository;
  userRepository: UserRepository;
  environmentRepository: EnvironmentRepository;
  serviceRepository: ServiceRepository;
  applicationRepository: ApplicationRepository;
  operatingSystemRepository: OperatingSystemRepository;
  dbmsRepository: DbmsRepository;
  serverRepository: ServerRepository;
  databaseRepository: DatabaseRepository;
  noteRepository: NoteRepository;
  dashboardRepository: DashboardRepository;
  infrastructureRepository: InfrastructureRepository;
  preferenceRepository: PreferenceRepository;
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
  // Antes de qualquer rota: a documentação da API é gerada a partir das rotas registadas
  const routes = collectRoutes(app);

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
  const vendorService = new VendorService(deps.vendorRepository, imageService, auditService);
  app.register(vendorRoutes, { prefix: "/vendors", service: vendorService });
  const environmentService = new EnvironmentService(deps.environmentRepository, auditService);
  app.register(environmentRoutes, { prefix: "/environments", service: environmentService });
  const serviceService = new ServiceService(deps.serviceRepository, auditService);
  app.register(serviceRoutes, { prefix: "/services", service: serviceService });
  const applicationService = new ApplicationService(deps.applicationRepository, auditService);
  app.register(applicationRoutes, { prefix: "/applications", service: applicationService });
  const operatingSystemService = new OperatingSystemService(
    deps.operatingSystemRepository,
    vendorService,
    imageService,
    auditService,
  );
  app.register(operatingSystemRoutes, { prefix: "/operating-systems", service: operatingSystemService });
  const dbmsService = new DbmsService(deps.dbmsRepository, vendorService, imageService, auditService);
  app.register(dbmsRoutes, { prefix: "/dbms", service: dbmsService });
  const serverService = new ServerService(deps.serverRepository, environmentService, operatingSystemService, auditService);
  app.register(serverRoutes, { prefix: "/servers", service: serverService });
  const databaseService = new DatabaseService(deps.databaseRepository, {
    servers: serverService,
    dbms: dbmsService,
    operatingSystems: operatingSystemService,
    services: serviceService,
    applications: applicationService,
    audit: auditService,
  });
  app.register(databaseRoutes, { prefix: "/databases", service: databaseService });
  const noteService = new NoteService(deps.noteRepository, databaseService, auditService, now);
  app.register(databaseNoteRoutes, { prefix: "/databases", service: noteService });
  app.register(notificationRoutes, { prefix: "/notifications", service: noteService });

  app.register(dashboardRoutes, { prefix: "/dashboard", service: new DashboardService(deps.dashboardRepository) });
  app.register(infrastructureRoutes, {
    prefix: "/infrastructure",
    service: new InfrastructureService(deps.infrastructureRepository),
  });
  app.register(preferenceRoutes, { prefix: "/preferences", service: new PreferenceService(deps.preferenceRepository) });

  const userService = new UserService(deps.userRepository, deps.profileRepository, imageService, auditService);
  app.register(profileRoutes, { prefix: "/profiles", service: new ProfileService(deps.profileRepository, auditService) });
  app.register(userRoutes, { prefix: "/users", service: userService });
  app.register(accountRoutes, { prefix: "/account", service: userService });
  app.register(docsRoutes, { prefix: "/docs", service: new DocsService(routes, APP_VERSION) });
  app.register(auditRoutes, { prefix: "/audit", service: auditService, now });

  if (deps.onClose) app.addHook("onClose", deps.onClose);

  return app;
}

export type App = ReturnType<typeof buildApp>;
