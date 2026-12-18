import { buildApp, type AppConfig, type AppDeps } from "../app.js";
import { signInternalToken } from "../lib/internal-token.js";
import { hashPassword } from "../lib/password.js";
import { InMemoryAuditRepository } from "../modules/audit/audit.repository.js";
import { InMemoryAuthRepository, type AuthUserRecord } from "../modules/auth/auth.repository.js";
import { InMemoryImageRepository } from "../modules/images/images.repository.js";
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
  const repositories = {
    authRepository: new InMemoryAuthRepository(Object.values(users)),
    auditRepository: new InMemoryAuditRepository(),
    imageRepository: new InMemoryImageRepository(),
    vendorRepository: new InMemoryVendorRepository(),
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
    permissions: new Set(permissions),
    ...overrides,
  };
}
