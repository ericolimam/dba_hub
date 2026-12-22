/**
 * Testes de integração contra o PostgreSQL real (base "dba_hub" com migrations e seed aplicados).
 * Validam que os repositories Prisma se comportam como os InMemory.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { createPrismaDeps } from "./container.js";
import { signInternalToken } from "./lib/internal-token.js";
import { ALL_PERMISSIONS, MODULES, fullAccess } from "./shared/modules.js";
import { PNG_1X1, multipartFile } from "./test/helpers.js";
import { PrismaNoteRepository } from "./modules/notes/notes.repository.js";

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
    const rows = profile.permissions.map(({ module, canView, canCreate, canEdit, canDelete }) => ({ module, canView, canCreate, canEdit, canDelete }));
    expect(rows.sort((x, y) => x.module.localeCompare(y.module))).toEqual(
      fullAccess().sort((x, y) => x.module.localeCompare(y.module)),
    );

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

  it("perfis, utilizadores, O meu perfil e auditoria com Prisma", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    const headers = { "x-internal-token": signInternalToken({ sub: admin.id }, secret) };
    const stamp = Date.now();

    const profile = await app.inject({
      method: "POST",
      url: "/profiles",
      headers,
      payload: {
        name: `ZZ Perfil ${stamp}`,
        permissions: [{ module: "servers", canView: true, canCreate: false, canEdit: true, canDelete: false }],
      },
    });
    expect(profile.statusCode).toBe(201);
    const profileId: string = profile.json().id;
    let userId: string | undefined;
    try {
      expect(profile.json().permissions).toHaveLength(MODULES.length);

      // A matriz é substituída por inteiro
      const patched = await app.inject({
        method: "PATCH",
        url: `/profiles/${profileId}`,
        headers,
        payload: { permissions: [{ module: "databases", canView: false, canCreate: true, canEdit: false, canDelete: false }] },
      });
      const rows = await prisma.profilePermission.findMany({ where: { profileId, OR: [{ canView: true }] } });
      expect(patched.statusCode).toBe(200);
      expect(rows.map((row) => row.module)).toEqual(["databases"]);

      const user = await app.inject({
        method: "POST",
        url: "/users",
        headers,
        payload: { name: `ZZ Utilizador ${stamp}`, email: `zz.${stamp}@Teste.local`, profileId, password: "segredo-123" },
      });
      expect(user.statusCode).toBe(201);
      userId = user.json().id as string;
      expect(user.json()).toMatchObject({ email: `zz.${stamp}@teste.local`, profile: { id: profileId } });

      const inUse = await app.inject({ method: "DELETE", url: `/profiles/${profileId}`, headers });
      expect(inUse.json().error.code).toBe("PROFILE_IN_USE");

      const list = await app.inject({ method: "GET", url: `/users?profileId=${profileId}&sort=lastLoginAt`, headers });
      expect(list.json()).toMatchObject({ total: 1, data: [{ id: userId }] });

      // O meu perfil, com o próprio utilizador
      const self = { "x-internal-token": signInternalToken({ sub: userId }, secret) };
      const account = await app.inject({ method: "PATCH", url: "/account", headers: self, payload: { phone: "910000000" } });
      expect(account.json()).toMatchObject({ id: userId, phone: "910000000" });
      const wrong = await app.inject({
        method: "POST",
        url: "/account/password",
        headers: self,
        payload: { currentPassword: "errada", newPassword: "outra-password-1" },
      });
      expect(wrong.json().error.code).toBe("INVALID_CURRENT_PASSWORD");

      // Com atividade registada (a alteração acima), o utilizador só pode ser inativado
      const withActivity = await app.inject({ method: "DELETE", url: `/users/${userId}`, headers });
      expect(withActivity.json().error.code).toBe("USER_IN_USE");

      const audit = await app.inject({
        method: "GET",
        url: `/audit?userId=${userId}&period=24h`,
        headers,
      });
      expect(audit.json()).toMatchObject({ total: 1, data: [{ action: "UPDATE", module: "users" }] });
      const auditUsers = await app.inject({ method: "GET", url: "/audit/users", headers });
      expect(auditUsers.json().data).toContainEqual({ id: userId, name: `ZZ Utilizador ${stamp}` });
    } finally {
      if (userId) {
        await prisma.auditLog.deleteMany({ where: { OR: [{ userId }, { entityId: userId }] } });
        await prisma.user.delete({ where: { id: userId } });
      }
      await prisma.auditLog.deleteMany({ where: { entityId: profileId } });
      await prisma.profile.delete({ where: { id: profileId } });
    }
  });

  it("ambientes, serviços, SO e SGBD com Prisma (seed, unicidade, opções e ordenação)", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    const headers = { "x-internal-token": signInternalToken({ sub: admin.id }, secret) };
    const get = async (url: string) => (await app.inject({ method: "GET", url, headers })).json();

    // Dados do seed
    expect((await get("/environments/options")).data).toContainEqual(
      expect.objectContaining({ name: "Produção", color: "#dc2626" }),
    );
    // Serviço próprio: os do seed podem ter sido alterados ou eliminados na base de dados em uso
    const serviceName = `ZZ Serviço ${Date.now()}`;
    const service = await prisma.service.create({ data: { name: serviceName } });
    try {
      const found = await get(`/services?q=${encodeURIComponent(serviceName.toLowerCase())}`);
      expect(found.data.map((s: { name: string }) => s.name)).toEqual([serviceName]);
    } finally {
      await prisma.service.delete({ where: { id: service.id } });
    }
    const byVendor = await get("/operating-systems?sort=vendor&order=asc&limit=200");
    expect(byVendor.data[0].vendor.name).toBe("Canonical");
    expect((await get("/dbms?q=micro")).total).toBe(1); // SQL Server, pelo fornecedor Microsoft

    const dup = await app.inject({
      method: "POST",
      url: "/operating-systems",
      headers,
      payload: { name: "windows server", version: "2022", vendorId: byVendor.data[0].vendorId },
    });
    expect(dup.json().error.code).toBe("OPERATING_SYSTEM_TAKEN");

    // CRUD de um SGBD sem fornecedor
    const name = `ZZ SGBD ${Date.now()}`;
    const created = await app.inject({ method: "POST", url: "/dbms", headers, payload: { name } });
    expect(created.json()).toMatchObject({ name, vendor: null, createdBy: { id: admin.id } });
    const id: string = created.json().id;
    const microsoft = await prisma.vendor.findUniqueOrThrow({ where: { name: "Microsoft" } });
    const patched = await app.inject({ method: "PATCH", url: `/dbms/${id}`, headers, payload: { vendorId: microsoft.id } });
    expect(patched.json().vendor).toMatchObject({ name: "Microsoft" });
    const removed = await app.inject({ method: "DELETE", url: `/dbms/${id}`, headers });
    expect(removed.statusCode).toBe(204);
    const audit = await prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { occurredAt: "asc" } });
    expect(audit.map((entry) => entry.action)).toEqual(["CREATE", "UPDATE", "DELETE"]);
    await prisma.auditLog.deleteMany({ where: { entityId: id } });
  });

  it("servidores e bancos de dados com Prisma (sublistas, versão atual, ordenação e eliminação)", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    const headers = { "x-internal-token": signInternalToken({ sub: admin.id }, secret) };
    const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
      app.inject({ method, url, headers, ...(payload && { payload }) });
    const production = await prisma.environment.findUniqueOrThrow({ where: { name: "Produção" } });
    const [windows, ubuntu] = await Promise.all([
      prisma.operatingSystem.findFirstOrThrow({ where: { name: "Windows Server", version: "2022" } }),
      prisma.operatingSystem.findFirstOrThrow({ where: { name: "Ubuntu Server" } }),
    ]);
    const sqlServer = await prisma.dbms.findUniqueOrThrow({ where: { name: "SQL Server" } });

    const suffix = Date.now();
    const server = await call("POST", "/servers", {
      name: `ZZ-SRV-${suffix}`,
      ipAddress: "192.0.2.10",
      environmentId: production.id,
      operatingSystemId: windows.id,
      cpuCount: 2,
      coresPerSocket: 4,
      infraType: "CLOUD",
    });
    expect(server.statusCode).toBe(201);
    const serverId: string = server.json().id;
    let databaseId = "";
    const service = await prisma.service.create({ data: { name: `ZZ Serviço ${suffix}` } });
    try {
      const database = await call("POST", "/databases", { name: "ZZ ERP", serverId, dbmsId: sqlServer.id, description: "Teste" });
      expect(database.statusCode).toBe(201);
      databaseId = database.json().id;
      expect(database.json()).toMatchObject({ environment: { name: "Produção" }, server: { ipAddress: "192.0.2.10" } });

      // Histórico do SGBD: a primeira é a atual e a nova atual desmarca a anterior (transação)
      const v1 = await call("POST", `/databases/${databaseId}/dbms-versions`, { version: "15.0", appliedAt: "2024-01-15" });
      expect(v1.json()).toMatchObject({ isCurrent: true, appliedAt: "2024-01-15T00:00:00.000Z" });
      await call("POST", `/databases/${databaseId}/dbms-versions`, { version: "16.0", isCurrent: true });
      const versions = (await call("GET", `/databases/${databaseId}/dbms-versions`)).json().data;
      // Sem data fica no fim
      expect(versions.map((v: { version: string; isCurrent: boolean }) => [v.version, v.isCurrent])).toEqual([
        ["15.0", false],
        ["16.0", true],
      ]);
      await call("POST", `/databases/${databaseId}/os-versions`, { operatingSystemId: ubuntu.id });
      await call("POST", `/databases/${databaseId}/services`, { serviceId: service.id, notes: "Diário" });
      await call("POST", `/databases/${databaseId}/hosted-databases`, { name: "Vendas" });
      const dupHosted = await call("POST", `/databases/${databaseId}/hosted-databases`, { name: "vendas" });
      expect(dupHosted.json().error.code).toBe("HOSTED_DATABASE_NAME_TAKEN");

      const listed = (await call("GET", `/databases?serverId=${serverId}&sort=environment&order=asc`)).json();
      expect(listed.data[0]).toMatchObject({
        currentDbmsVersion: "16.0",
        currentOperatingSystem: { name: "Ubuntu Server" },
        services: [{ name: service.name }],
        hostedDatabaseCount: 1,
      });
      expect((await call("GET", `/databases?q=vendas&serverId=${serverId}`)).json().total).toBe(1);
      expect((await call("GET", `/servers/${serverId}`)).json().databaseCount).toBe(1);
      expect((await call("DELETE", `/servers/${serverId}`)).json().error.code).toBe("SERVER_IN_USE");

      // Eliminar a versão atual promove a mais recente das restantes
      const current = versions.find((v: { isCurrent: boolean }) => v.isCurrent);
      await call("DELETE", `/databases/${databaseId}/dbms-versions/${current.id}`);
      expect((await call("GET", `/databases/${databaseId}`)).json().currentDbmsVersion).toBe("15.0");

      expect((await call("DELETE", `/databases/${databaseId}`)).statusCode).toBe(204);
      expect(await prisma.databaseService.count({ where: { databaseId } })).toBe(0);
      expect(await prisma.hostedDatabase.count({ where: { databaseId } })).toBe(0);
      databaseId = "";
      expect((await call("DELETE", `/servers/${serverId}`)).statusCode).toBe(204);
    } finally {
      if (databaseId) await prisma.database.deleteMany({ where: { id: databaseId } });
      await prisma.server.deleteMany({ where: { id: serverId } });
      await prisma.service.delete({ where: { id: service.id } });
      await prisma.auditLog.deleteMany({
        where: { OR: [{ entityId: serverId }, { entityLabel: { startsWith: "ZZ ERP" } }] },
      });
    }
  });

  it("notas e notificações com Prisma (repositório, com um utilizador temporário)", async () => {
    const stamp = Date.now();
    const repository = new PrismaNoteRepository(prisma);
    const [environment, os, dbms, profile] = await Promise.all([
      prisma.environment.findFirstOrThrow(),
      prisma.operatingSystem.findFirstOrThrow(),
      prisma.dbms.findFirstOrThrow(),
      prisma.profile.findFirstOrThrow(),
    ]);
    const user = await prisma.user.create({
      data: { name: "ZZ Notas", email: `zz-notas-${stamp}@test.local`, passwordHash: "x", profileId: profile.id, active: false },
    });
    const server = await prisma.server.create({
      data: {
        name: `ZZ-NOTAS-${stamp}`,
        ipAddress: "192.0.2.11",
        environmentId: environment.id,
        operatingSystemId: os.id,
        cpuCount: 1,
        coresPerSocket: 1,
        infraType: "CLOUD",
      },
    });
    const mine = async () =>
      (await repository.unseen(user.id, 50)).data.filter((note) => note.createdBy?.id === user.id).map((n) => n.content);
    try {
      const database = await prisma.database.create({ data: { name: "ZZ Notas", serverId: server.id, dbmsId: dbms.id } });
      const first = await repository.create(database.id, "Um", user.id);
      await new Promise((resolve) => setTimeout(resolve, 5));
      await repository.create(database.id, "Dois", user.id);
      expect((await repository.list(database.id)).map((note) => note.content)).toEqual(["Dois", "Um"]);
      expect(await mine()).toEqual(["Dois", "Um"]);

      await repository.markSeen(user.id, first.createdAt);
      expect(await mine()).toEqual(["Dois"]);
      await repository.markSeen(user.id, new Date(0)); // não anda para trás
      expect(await mine()).toEqual(["Dois"]);

      const edited = await repository.update(first.id, "Um (rev.)", new Date());
      expect(edited).toMatchObject({ content: "Um (rev.)", database: { name: "ZZ Notas" } });
      expect(await repository.find(server.id, first.id)).toBeNull();

      // As notas desaparecem com o banco de dados
      await prisma.database.delete({ where: { id: database.id } });
      expect(await prisma.databaseNote.count({ where: { databaseId: database.id } })).toBe(0);
    } finally {
      await prisma.database.deleteMany({ where: { serverId: server.id } });
      await prisma.server.delete({ where: { id: server.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("dashboard com Prisma: totais coerentes com as tabelas", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@dbahub.local" } });
    const headers = { "x-internal-token": signInternalToken({ sub: admin.id }, secret) };
    const response = await app.inject({ method: "GET", url: "/dashboard", headers });
    expect(response.statusCode).toBe(200);
    const { databases, servers } = response.json();
    expect(databases.total).toBe(await prisma.database.count({ where: { active: true } }));
    expect(servers.total).toBe(await prisma.server.count({ where: { active: true } }));
    const sum = (items: { count: number }[]) => items.reduce((total, item) => total + item.count, 0);
    expect(sum(databases.byEnvironment)).toBe(databases.total);
    expect(sum(databases.byDbms)).toBe(databases.total);
    expect(sum(databases.dbmsVersions)).toBe(databases.total);
    expect(sum(servers.byOperatingSystem)).toBe(servers.total);
    // Todos os ambientes ativos aparecem, mesmo sem bancos de dados
    expect(databases.byEnvironment).toHaveLength(await prisma.environment.count({ where: { active: true } }));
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
