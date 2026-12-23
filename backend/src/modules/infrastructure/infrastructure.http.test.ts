import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";
import { fullAccess, normalizeMatrix, toPermissionKeys } from "../../shared/modules.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeEach(async () => {
  ctx = await buildTestApp();
});

afterEach(async () => {
  await ctx.app.close();
});

/**
 * Serviço "Vendas" em 3 bancos de dados ativos (2 no SRV-A de Produção, 1 no SRV-B de Testes),
 * mais um banco inativo e um banco de outro serviço, que não aparecem.
 */
async function seed() {
  const userId = ctx.users.admin.id;
  const production = await ctx.environmentRepository.create({ name: "Produção", color: "#dc2626", active: true }, userId);
  const tests = await ctx.environmentRepository.create({ name: "Testes", color: "#16a34a", active: true }, userId);
  const vendor = await ctx.vendorRepository.create({ name: "Oracle", logoId: null, active: true }, userId);
  const linux = await ctx.operatingSystemRepository.create(
    { name: "Oracle Linux", version: "9.6", vendorId: vendor.id, logoId: null, active: true },
    userId,
  );
  const postgres = await ctx.dbmsRepository.create({ name: "PostgreSQL", vendorId: null, logoId: null, active: true }, userId);
  const mysql = await ctx.dbmsRepository.create({ name: "MySQL", vendorId: null, logoId: null, active: true }, userId);
  const sales = await ctx.serviceRepository.create({ name: "Vendas", active: true }, userId);
  const other = await ctx.serviceRepository.create({ name: "Outro", active: true }, userId);

  const server = (name: string, environmentId: string, ipAddress: string) =>
    ctx.serverRepository.create(
      {
        name,
        ipAddress,
        environmentId,
        operatingSystemId: linux.id,
        cpuCount: 2,
        coresPerSocket: 4,
        infraType: "CLOUD",
        active: true,
      },
      userId,
    );
  const srvA = await server("SRV-A", production.id, "10.0.0.1");
  const srvB = await server("SRV-B", tests.id, "10.0.0.2");

  const database = async (
    name: string,
    serverId: string,
    dbmsId: string,
    serviceId: string,
    active = true,
    isBackup = false,
  ) => {
    const created = await ctx.databaseRepository.create(
      { name, serverId, dbmsId, description: null, isBackup, isReplica: false, active },
      userId,
    );
    await ctx.databaseRepository.addService(created.id, serviceId, null);
    return created;
  };
  const pg = await database("PG", srvA.id, postgres.id, sales.id);
  await database("MY", srvA.id, mysql.id, sales.id);
  const pgTst = await database("PG-TST", srvB.id, postgres.id, sales.id, true, true);
  await database("Velho", srvB.id, mysql.id, sales.id, false);
  await database("Outro", srvB.id, mysql.id, other.id);

  await ctx.databaseRepository.createDbmsVersion(pg.id, { version: "16.4", appliedAt: null, notes: null, isCurrent: true }, userId);
  const portal = await ctx.applicationRepository.create({ name: "Portal", description: null, active: true }, userId);
  const crm = await ctx.applicationRepository.create({ name: "CRM", description: null, active: true }, userId);
  await ctx.databaseRepository.createHostedDatabase(pg.id, { name: "faturas", notes: null, applicationIds: [portal.id] }, userId);
  await ctx.databaseRepository.createHostedDatabase(pg.id, { name: "clientes", notes: null, applicationIds: [portal.id, crm.id] }, userId);
  await ctx.databaseRepository.createHostedDatabase(pg.id, { name: "logs", notes: null, applicationIds: [] }, userId);
  await ctx.databaseRepository.createHostedDatabase(pgTst.id, { name: "faturas_tst", notes: null, applicationIds: [portal.id] }, userId);
  return { sales, portal, crm };
}

describe("GET /infrastructure", () => {
  it("servidores do serviço agrupados por ambiente, com SO, SGBD e bases hospedadas", async () => {
    const { sales } = await seed();
    const auditBefore = ctx.auditRepository.entries.length;
    const response = await ctx.app.inject({
      method: "GET",
      url: `/infrastructure?serviceId=${sales.id}`,
      headers: tokenFor(ctx.users.admin.id),
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();

    expect(body.kind).toBe("service");
    expect(body.subject).toEqual({ id: sales.id, name: "Vendas" });
    expect(body.totals).toEqual({ environments: 2, servers: 2, databases: 3, hostedDatabases: 4 });
    expect(body.environments.map((e: { name: string }) => e.name)).toEqual(["Produção", "Testes"]);

    const [srvA] = body.environments[0].servers;
    expect(srvA).toMatchObject({
      name: "SRV-A",
      ipAddress: "10.0.0.1",
      infraType: "CLOUD",
      operatingSystem: { name: "Oracle Linux", version: "9.6" },
    });
    expect(srvA.databases.map((d: { name: string; dbms: { name: string } }) => [d.name, d.dbms.name])).toEqual([
      ["MY", "MySQL"],
      ["PG", "PostgreSQL"],
    ]);
    expect(srvA.databases[1].currentDbmsVersion).toBe("16.4");
    expect(srvA.databases[1].hostedDatabases.map((h: { name: string }) => h.name)).toEqual(["clientes", "faturas", "logs"]);

    // Só o banco ativo do serviço; "Velho" (inativo) e "Outro" (outro serviço) ficam de fora
    expect(body.environments[1].servers[0].databases.map((d: { name: string }) => d.name)).toEqual(["PG-TST"]);
    // Indicação de backup por banco de dados
    expect(srvA.databases.map((d: { isBackup: boolean }) => d.isBackup)).toEqual([false, false]);
    expect(body.environments[1].servers[0].databases[0].isBackup).toBe(true);

    // Consulta: não regista auditoria
    expect(ctx.auditRepository.entries.length).toBe(auditBefore);
  });

  it("aplicação: só os bancos com bases associadas, e só essas bases", async () => {
    const { portal, crm } = await seed();
    const headers = tokenFor(ctx.users.admin.id);
    const response = await ctx.app.inject({ method: "GET", url: `/infrastructure?applicationId=${portal.id}`, headers });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.kind).toBe("application");
    expect(body.subject).toEqual({ id: portal.id, name: "Portal" });
    expect(body.totals).toEqual({ environments: 2, servers: 2, databases: 2, hostedDatabases: 3 });
    const [srvA] = body.environments[0].servers;
    // "MY" não tem bases da aplicação; em "PG", "logs" não é da aplicação
    expect(srvA.databases.map((d: { name: string }) => d.name)).toEqual(["PG"]);
    expect(srvA.databases[0].hostedDatabases.map((h: { name: string }) => h.name)).toEqual(["clientes", "faturas"]);
    expect(body.environments[1].servers[0].databases[0].hostedDatabases.map((h: { name: string }) => h.name)).toEqual([
      "faturas_tst",
    ]);

    const other = (await ctx.app.inject({ method: "GET", url: `/infrastructure?applicationId=${crm.id}`, headers })).json();
    expect(other.totals).toEqual({ environments: 1, servers: 1, databases: 1, hostedDatabases: 1 });
  });

  it("indica um serviço ou uma aplicação, não os dois", async () => {
    const headers = tokenFor(ctx.users.admin.id);
    const id = "00000000-0000-4000-8000-000000000000";
    const none = await ctx.app.inject({ method: "GET", url: "/infrastructure", headers });
    expect(none.statusCode).toBe(400);
    const both = await ctx.app.inject({ method: "GET", url: `/infrastructure?serviceId=${id}&applicationId=${id}`, headers });
    expect(both.statusCode).toBe(400);
    const missing = await ctx.app.inject({ method: "GET", url: `/infrastructure?applicationId=${id}`, headers });
    expect(missing.json().error.code).toBe("APPLICATION_NOT_FOUND");
  });

  it("serviço inexistente: 404; serviceId inválido: 400", async () => {
    const headers = tokenFor(ctx.users.admin.id);
    const missing = await ctx.app.inject({
      method: "GET",
      url: "/infrastructure?serviceId=00000000-0000-4000-8000-000000000000",
      headers,
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe("SERVICE_NOT_FOUND");
    const invalid = await ctx.app.inject({ method: "GET", url: "/infrastructure?serviceId=abc", headers });
    expect(invalid.statusCode).toBe(400);
  });

  it("exige infrastructure.view, que também dá acesso às opções de serviços", async () => {
    const { sales } = await seed();
    const headers = tokenFor(ctx.users.reader.id);
    const denied = await ctx.app.inject({ method: "GET", url: `/infrastructure?serviceId=${sales.id}`, headers });
    expect(denied.statusCode).toBe(403);

    ctx.authRepository.users.find((user) => user.id === ctx.users.reader.id)!.profile = {
      ...ctx.users.reader.profile,
      permissions: [{ module: "infrastructure", canView: true, canCreate: false, canEdit: false, canDelete: false }],
    };
    const allowed = await ctx.app.inject({ method: "GET", url: `/infrastructure?serviceId=${sales.id}`, headers });
    expect(allowed.statusCode).toBe(200);
    const options = await ctx.app.inject({ method: "GET", url: "/services/options", headers });
    expect(options.statusCode).toBe(200);
    expect(options.json().data.map((s: { name: string }) => s.name)).toContain("Vendas");
    const applications = await ctx.app.inject({ method: "GET", url: "/applications/options", headers });
    expect(applications.json().data.map((a: { name: string }) => a.name)).toEqual(["CRM", "Portal"]);
  });
});

describe("módulo só de consulta", () => {
  it("infrastructure só tem a permissão ver", () => {
    expect(fullAccess().find((row) => row.module === "infrastructure")).toEqual({
      module: "infrastructure",
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
    });
    const row = { module: "infrastructure", canView: false, canCreate: true, canEdit: true, canDelete: true };
    const rows = [row];
    expect(normalizeMatrix(rows).find((row) => row.module === "infrastructure")?.canView).toBe(false);
    expect(toPermissionKeys(rows)).toEqual([]);
    expect(toPermissionKeys([{ ...row, canView: true }])).toEqual(["infrastructure.view"]);
  });
});
