import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;

beforeEach(async () => {
  ctx = await buildTestApp();
});

afterEach(async () => {
  await ctx.app.close();
});

/** Catálogo pequeno: 2 ambientes (um sem bancos de dados), 2 SO, 2 SGBD, 3 servidores e 4 bancos de dados. */
async function seed() {
  const userId = ctx.users.admin.id;
  const vendor = await ctx.vendorRepository.create({ name: "Microsoft", logoId: null, active: true }, userId);
  const production = await ctx.environmentRepository.create({ name: "Produção", color: "#dc2626", active: true }, userId);
  await ctx.environmentRepository.create({ name: "Testes", color: "#16a34a", active: true }, userId);
  await ctx.environmentRepository.create({ name: "Antigo", color: "#000000", active: false }, userId);
  const windows = await ctx.operatingSystemRepository.create(
    { name: "Windows Server", version: "2022", vendorId: vendor.id, logoId: null, active: true },
    userId,
  );
  const ubuntu = await ctx.operatingSystemRepository.create(
    { name: "Ubuntu Server", version: "24.04", vendorId: vendor.id, logoId: null, active: true },
    userId,
  );
  const sqlServer = await ctx.dbmsRepository.create({ name: "SQL Server", vendorId: vendor.id, logoId: null, active: true }, userId);
  const postgres = await ctx.dbmsRepository.create({ name: "PostgreSQL", vendorId: null, logoId: null, active: true }, userId);
  const server = (name: string, osId: string, infraType: "CLOUD" | "ON_PREM", active = true) =>
    ctx.serverRepository.create(
      {
        name,
        ipAddress: "10.0.0.1",
        environmentId: production.id,
        operatingSystemId: osId,
        cpuCount: 2,
        coresPerSocket: 4,
        infraType,
        active,
      },
      userId,
    );
  const srv1 = await server("SRV1", windows.id, "ON_PREM");
  const srv2 = await server("SRV2", ubuntu.id, "CLOUD");
  await server("SRV-OFF", windows.id, "CLOUD", false);
  const database = (name: string, serverId: string, dbmsId: string, active = true) =>
    ctx.databaseRepository.create({ name, serverId, dbmsId, description: null, isBackup: false, isReplica: false, active }, userId);
  const erp = await database("ERP", srv1.id, sqlServer.id);
  const crm = await database("CRM", srv1.id, sqlServer.id);
  await database("BI", srv2.id, postgres.id);
  await database("Velho", srv2.id, postgres.id, false);
  for (const db of [erp, crm]) {
    await ctx.databaseRepository.createDbmsVersion(db.id, { version: "16.0", appliedAt: null, notes: null, isCurrent: true }, userId);
  }
  await ctx.databaseRepository.createHostedDatabase(erp.id, { name: "Vendas", notes: null, applicationIds: [] }, userId);
  await ctx.databaseRepository.createHostedDatabase(erp.id, { name: "RH", notes: null, applicationIds: [] }, userId);
  await ctx.databaseRepository.createHostedDatabase(crm.id, { name: "Clientes", notes: null, applicationIds: [] }, userId);
}

describe("GET /dashboard", () => {
  it("agrega só registos ativos: totais, por ambiente (com zeros), SGBD, versões e SO", async () => {
    await seed();
    const response = await ctx.app.inject({ method: "GET", url: "/dashboard", headers: tokenFor(ctx.users.admin.id) });
    expect(response.statusCode).toBe(200);
    const { databases, servers } = response.json();

    expect(databases).toMatchObject({ total: 3, hostedDatabases: 3 });
    expect(databases.byEnvironment.map((e: { name: string; count: number }) => [e.name, e.count])).toEqual([
      ["Produção", 3],
      ["Testes", 0],
    ]);
    expect(databases.byDbms.map((d: { name: string; count: number }) => [d.name, d.count])).toEqual([
      ["SQL Server", 2],
      ["PostgreSQL", 1],
    ]);
    expect(
      databases.dbmsVersions.map((v: { dbms: { name: string }; version: string | null; count: number }) => [
        v.dbms.name,
        v.version,
        v.count,
      ]),
    ).toEqual([
      ["SQL Server", "16.0", 2],
      ["PostgreSQL", null, 1],
    ]);

    expect(servers).toMatchObject({ total: 2, cores: 16, cloud: 1, onPrem: 1 });
    expect(servers.byOperatingSystem.map((o: { name: string; count: number }) => [o.name, o.count])).toEqual([
      ["Ubuntu Server", 1],
      ["Windows Server", 1],
    ]);
  });

  it("cada secção exige ver o módulo; sem nenhum dos dois, 403", async () => {
    await seed();
    // Perfil Consulta: só servers.view
    const reader = await ctx.app.inject({ method: "GET", url: "/dashboard", headers: tokenFor(ctx.users.reader.id) });
    expect(reader.statusCode).toBe(200);
    expect(reader.json().databases).toBeNull();
    expect(reader.json().servers.total).toBe(2);

    ctx.authRepository.users.find((user) => user.id === ctx.users.reader.id)!.profile = {
      ...ctx.users.reader.profile,
      permissions: [{ module: "vendors", canView: true, canCreate: false, canEdit: false, canDelete: false }],
    };
    const none = await ctx.app.inject({ method: "GET", url: "/dashboard", headers: tokenFor(ctx.users.reader.id) });
    expect(none.statusCode).toBe(403);
  });
});
