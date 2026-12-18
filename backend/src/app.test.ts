/**
 * Testes de integração contra o PostgreSQL real (base "dba_hub" com migrations e seed aplicados).
 * Validam que os repositories Prisma se comportam como os InMemory.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { createPrismaDeps } from "./container.js";
import { signInternalToken } from "./lib/internal-token.js";
import { ALL_PERMISSIONS, MODULES } from "./shared/modules.js";
import { PNG_1X1, multipartFile } from "./test/helpers.js";

const prisma = new PrismaClient();
const secret = process.env.INTERNAL_TOKEN_SECRET!;
const app = buildApp(createPrismaDeps(prisma), { internalTokenSecret: secret });

beforeAll(() => app.ready());
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("integração com PostgreSQL", () => {
  it("GET /health responde ok com a base de dados ligada", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", database: "up" });
  });

  it("o seed cria o perfil Administrador com acesso total e o utilizador admin", async () => {
    const profile = await prisma.profile.findUniqueOrThrow({
      where: { name: "Administrador" },
      include: { permissions: true },
    });
    expect(profile.isSystem).toBe(true);
    expect(profile.permissions).toHaveLength(MODULES.length);
    expect(profile.permissions.every((p) => p.canView && p.canCreate && p.canEdit && p.canDelete)).toBe(true);

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    expect(admin.profileId).toBe(profile.id);
  });

  it.skipIf(!process.env.SEED_ADMIN_PASSWORD)("login do admin do seed e /auth/me com todas as permissões", async () => {
    const service = { "x-internal-token": signInternalToken({ sub: null }, secret) };
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { ...service, "x-client-ip": "127.0.0.99" },
      payload: { email: "ADMIN@dbahub.local", password: process.env.SEED_ADMIN_PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    const user = login.json().user;
    expect(user).toMatchObject({ email: "admin@dbahub.local", profileName: "Administrador" });

    const me = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { "x-internal-token": signInternalToken({ sub: user.id }, secret) },
    });
    expect(me.json().user.permissions).toEqual(ALL_PERMISSIONS);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.lastLoginAt).not.toBeNull();
  });

  it("fornecedores com Prisma: CRUD com logótipo, em uso e auditoria", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    const headers = { "x-internal-token": signInternalToken({ sub: admin.id }, secret) };
    const file = multipartFile(PNG_1X1);
    const upload = await app.inject({
      method: "POST",
      url: "/images",
      headers: { ...headers, ...file.headers },
      payload: file.payload,
    });
    expect(upload.statusCode).toBe(201);
    const logoId: string = upload.json().id;
    const name = `ZZ Fornecedor ${Date.now()}`;

    const created = await app.inject({ method: "POST", url: "/vendors", headers, payload: { name, logoId } });
    expect(created.statusCode).toBe(201);
    const id: string = created.json().id;
    try {
      expect(created.json()).toMatchObject({ logoId, createdBy: { id: admin.id, name: admin.name } });
      const dup = await app.inject({ method: "POST", url: "/vendors", headers, payload: { name: name.toUpperCase() } });
      expect(dup.json().error.code).toBe("VENDOR_NAME_TAKEN");

      const image = await app.inject({ method: "GET", url: `/images/${logoId}`, headers });
      expect(image.rawPayload.equals(PNG_1X1)).toBe(true);

      // A Microsoft do seed tem sistemas operacionais: não pode ser eliminada
      const microsoft = await prisma.vendor.findUniqueOrThrow({ where: { name: "Microsoft" } });
      const inUse = await app.inject({ method: "DELETE", url: `/vendors/${microsoft.id}`, headers });
      expect(inUse.json().error.code).toBe("VENDOR_IN_USE");
    } finally {
      await app.inject({ method: "DELETE", url: `/vendors/${id}`, headers });
    }
    expect(await prisma.image.count({ where: { id: logoId } })).toBe(0);
    const audit = await prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { occurredAt: "asc" } });
    expect(audit.map((entry) => entry.action)).toEqual(["CREATE", "DELETE"]);
    expect(audit[0]).toMatchObject({ module: "vendors", userId: admin.id, entityLabel: name });
  });

  it("guarda e lê imagens em bytea", async () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const image = await prisma.image.create({ data: { data: bytes, mimeType: "image/png", size: bytes.length } });
    try {
      const read = await prisma.image.findUniqueOrThrow({ where: { id: image.id } });
      expect(Buffer.from(read.data).equals(bytes)).toBe(true);
    } finally {
      await prisma.image.delete({ where: { id: image.id } });
    }
  });
});
