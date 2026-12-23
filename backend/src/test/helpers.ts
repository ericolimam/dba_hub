import { buildApp, type AppConfig, type AppDeps } from "../app.js";
import { signInternalToken } from "../lib/internal-token.js";
import { hashPassword } from "../lib/password.js";
import { InMemoryAuditRepository } from "../modules/audit/audit.repository.js";
import { InMemoryAuthRepository, type AuthUserRecord } from "../modules/auth/auth.repository.js";
import { InMemoryImageRepository } from "../modules/images/images.repository.js";
import { InMemoryProfileRepository } from "../modules/profiles/profiles.in-memory.js";
import { InMemoryUserRepository } from "../modules/users/users.in-memory.js";
import { InMemoryEnvironmentRepository } from "../modules/environments/environments.in-memory.js";
import { InMemoryServiceRepository } from "../modules/services/services.in-memory.js";
import { InMemoryApplicationRepository } from "../modules/applications/applications.in-memory.js";
import { InMemoryOperatingSystemRepository } from "../modules/operating-systems/operating-systems.in-memory.js";
import { InMemoryDbmsRepository } from "../modules/dbms/dbms.in-memory.js";
import { InMemoryServerRepository } from "../modules/servers/servers.in-memory.js";
import { InMemoryDatabaseRepository } from "../modules/databases/databases.in-memory.js";
import { InMemoryNoteRepository } from "../modules/notes/notes.in-memory.js";
import { InMemoryDashboardRepository } from "../modules/dashboard/dashboard.repository.js";
import { InMemoryInfrastructureRepository } from "../modules/infrastructure/infrastructure.repository.js";
import { InMemoryPreferenceRepository } from "../modules/preferences/preferences.repository.js";
import { InMemoryVendorRepository } from "../modules/vendors/vendors.in-memory.js";
import type { Actor } from "../modules/auth/auth.service.js";
import { fullAccess, type Permission } from "../shared/modules.js";

export const TEST_SECRET = "test-secret-with-at-least-32-characters!!";
export const PASSWORD = "Password123!";
export const TEST_NOW = new Date("2026-12-18T10:00:00Z");

const PASSWORD_HASH = await hashPassword(PASSWORD);

type ProfileRecord = AuthUserRecord["profile"];

export const ADMIN_PROFILE: ProfileRecord = {
  id: "00000000-0000-4000-8000-0000000000a1",
  name: "Administrador",
  isSystem: true,
  active: true,
  permissions: fullAccess(),
};

export const READ_ONLY_PROFILE: ProfileRecord = {
  id: "00000000-0000-4000-8000-0000000000a2",
  name: "Consulta",
  isSystem: false,
  active: true,
  permissions: [{ module: "servers", canView: true, canCreate: false, canEdit: false, canDelete: false }],
};

export function makeUser(overrides: Partial<AuthUserRecord> & { id: string; email: string }): AuthUserRecord {
  return {
    name: "Utilizador Teste",
    passwordHash: PASSWORD_HASH,
    photoId: null,
    active: true,
    profile: READ_ONLY_PROFILE,
    ...overrides,
  };
}

/** Utilizadores de teste comuns. */
export function testUsers() {
  return {
    admin: makeUser({ id: "aaaaaaaa-0000-4000-8000-000000000001", email: "admin@test.local", profile: ADMIN_PROFILE }),
    reader: makeUser({ id: "aaaaaaaa-0000-4000-8000-000000000002", email: "reader@test.local" }),
    inactive: makeUser({ id: "aaaaaaaa-0000-4000-8000-000000000003", email: "inactive@test.local", active: false }),
  };
}

/** App completa com dependências em memória (sem PostgreSQL). */
export async function buildTestApp(
  deps: Partial<AppDeps> = {},
  config: Partial<AppConfig> = {},
  /** Para registar rotas extra de teste antes de `ready()`. */
  beforeReady?: (app: ReturnType<typeof buildApp>) => void,
) {
  const users = testUsers();
  const profileRepository = new InMemoryProfileRepository();
  const vendorRepository = new InMemoryVendorRepository();
  const environmentRepository = new InMemoryEnvironmentRepository();
  const serviceRepository = new InMemoryServiceRepository();
  const applicationRepository = new InMemoryApplicationRepository();
  const operatingSystemRepository = new InMemoryOperatingSystemRepository(vendorRepository);
  const dbmsRepository = new InMemoryDbmsRepository(vendorRepository);
  const serverRepository = new InMemoryServerRepository(environmentRepository, operatingSystemRepository);
  const databaseRepository = new InMemoryDatabaseRepository({
    servers: serverRepository,
    dbms: dbmsRepository,
    operatingSystems: operatingSystemRepository,
    services: serviceRepository,
    applications: applicationRepository,
  });
  const authRepository = new InMemoryAuthRepository(Object.values(users));
  const repositories = {
    authRepository,
    auditRepository: new InMemoryAuditRepository(),
    imageRepository: new InMemoryImageRepository(),
    vendorRepository,
    profileRepository,
    userRepository: new InMemoryUserRepository(profileRepository),
    environmentRepository,
    serviceRepository,
    applicationRepository,
    operatingSystemRepository,
    dbmsRepository,
    serverRepository,
    databaseRepository,
    noteRepository: new InMemoryNoteRepository({
      users: deps.authRepository ?? authRepository,
      databases: databaseRepository,
    }),
    dashboardRepository: new InMemoryDashboardRepository({
      databases: databaseRepository,
      servers: serverRepository,
      environments: environmentRepository,
    }),
    infrastructureRepository: new InMemoryInfrastructureRepository({
      databases: databaseRepository,
      servers: serverRepository,
      services: serviceRepository,
      applications: applicationRepository,
    }),
    preferenceRepository: new InMemoryPreferenceRepository(),
  };
  const app = buildApp(
    { ...repositories, now: () => TEST_NOW, checkDatabase: async () => {}, ...deps },
    { internalTokenSecret: TEST_SECRET, ...config },
  );
  beforeReady?.(app);
  await app.ready();
  return { app, users, ...repositories };
}

/** Parâmetros de listagem sem filtros (para testes de services). */
export const LIST_ALL = { limit: 50, offset: 0, order: "asc" as const };

/** PNG mínimo válido (1x1), para testes de imagens. */
export const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Corpo multipart/form-data com um ficheiro no campo "file". */
export function multipartFile(buffer: Buffer, filename = "logo.png", contentType = "image/png") {
  const boundary = "----dbahub-test-boundary";
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    ),
    buffer,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { payload, headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

export function tokenFor(userId: string | null) {
  return { "x-internal-token": signInternalToken({ sub: userId }, TEST_SECRET) };
}

/** Actor para testes unitários de services (sem HTTP). */
export function actorWith(permissions: Permission[] = [], overrides: Partial<Actor> = {}): Actor {
  return {
    userId: "aaaaaaaa-0000-4000-8000-000000000001",
    name: "Utilizador Teste",
    profileId: ADMIN_PROFILE.id,
    isAdmin: false,
    permissions: new Set(permissions),
    ...overrides,
  };
}
