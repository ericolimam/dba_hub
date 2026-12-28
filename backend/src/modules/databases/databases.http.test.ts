import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { buildTestApp, tokenFor } from "../../test/helpers.js";

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;
let admin: Record<string, string>;
/** Cadastros base criados em cada teste. */
let ids: { production: string; windows: string; linux: string; sqlServer: string; backup: string; agent: string };

beforeEach(async () => {
  ctx = await buildTestApp();
  admin = tokenFor(ctx.users.admin.id);
  const userId = ctx.users.admin.id;
  const vendor = await ctx.vendorRepository.create({ name: "Microsoft", logoId: null, active: true }, userId);
  const os = (name: string, version: string) =>
    ctx.operatingSystemRepository.create({ name, version, vendorId: vendor.id, logoId: null, active: true }, userId);
  ids = {
    production: (await ctx.environmentRepository.create({ name: "Produção", color: "#dc2626", active: true }, userId)).id,
    windows: (await os("Windows Server", "2022")).id,
    linux: (await os("Ubuntu Server", "24.04")).id,
    sqlServer: (await ctx.dbmsRepository.create({ name: "SQL Server", vendorId: vendor.id, logoId: null, active: true }, userId))
      .id,
    backup: (await ctx.serviceRepository.create({ name: "Backup", active: true }, userId)).id,
    agent: (await ctx.serviceRepository.create({ name: "SQL Server Agent", active: true }, userId)).id,
  };
});

afterEach(async () => {
  await ctx.app.close();
});

const request = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown, headers = admin) =>
  ctx.app.inject({ method, url, headers, ...(payload !== undefined && { payload: payload as object }) });

const serverBody = (overrides: Record<string, unknown> = {}) => ({
  name: "SRV-SQL-01",
  ipAddress: "10.0.0.10",
  environmentId: ids.production,
  operatingSystemId: ids.windows,
  cpuCount: 2,
  coresPerSocket: 8,
  infraType: "ON_PREM",
  ...overrides,
});

async function createServer(overrides: Record<string, unknown> = {}) {
  const response = await request("POST", "/servers", serverBody(overrides));
  expect(response.statusCode).toBe(201);
  return response.json() as { id: string; name: string };
}

async function createDatabase(serverId: string, name = "ERP") {
  const response = await request("POST", "/databases", { name, serverId, dbmsId: ids.sqlServer, description: "  " });
  expect(response.statusCode).toBe(201);
  return response.json() as { id: string; name: string };
}

describe("HTTP /servers", () => {
  it("valida IP, números e tipo de infraestrutura; devolve ambiente e SO", async () => {
    const invalid = await request("POST", "/servers", serverBody({ ipAddress: "10.0.0.300", cpuCount: 0, infraType: "X" }));
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");

    const created = await request("POST", "/servers", serverBody({ ipAddress: "fe80::1" }));
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      name: "SRV-SQL-01",
      ipAddress: "fe80::1",
      environment: { name: "Produção", color: "#dc2626" },
      operatingSystem: { name: "Windows Server", version: "2022" },
      infraType: "ON_PREM",
      databaseCount: 0,
      active: true,
    });

    const dup = await request("POST", "/servers", serverBody({ name: "srv-sql-01" }));
    expect(dup.json().error.code).toBe("SERVER_NAME_TAKEN");
  });

  it("filtra por ambiente, SO e tipo; pesquisa por IP; ordena pelo SO", async () => {
    await createServer();
    await createServer({ name: "SRV-LNX-01", ipAddress: "10.0.1.5", operatingSystemId: ids.linux, infraType: "CLOUD" });

    const cloud = await request("GET", "/servers?infraType=CLOUD");
    expect(cloud.json().data.map((s: { name: string }) => s.name)).toEqual(["SRV-LNX-01"]);
    const byOs = await request("GET", `/servers?operatingSystemId=${ids.windows}`);
    expect(byOs.json().total).toBe(1);
    const byIp = await request("GET", "/servers?q=10.0.1");
    expect(byIp.json().data[0].name).toBe("SRV-LNX-01");
    const sorted = await request("GET", "/servers?sort=operatingSystem&order=asc");
    expect(sorted.json().data.map((s: { name: string }) => s.name)).toEqual(["SRV-LNX-01", "SRV-SQL-01"]);
  });

  it("ambiente ou SO inativos não podem ser escolhidos, mas o servidor antigo continua editável", async () => {
    const server = await createServer();
    await ctx.operatingSystemRepository.update(ids.windows, { active: false });

    const blocked = await request("POST", "/servers", serverBody({ name: "SRV-NOVO" }));
    expect(blocked.json().error.code).toBe("OPERATING_SYSTEM_INACTIVE");
    const edited = await request("PATCH", `/servers/${server.id}`, { operatingSystemId: ids.windows, cpuCount: 4 });
    expect(edited.statusCode).toBe(200);
    expect(edited.json().cpuCount).toBe(4);

    await ctx.environmentRepository.update(ids.production, { active: false });
    const noEnv = await request("POST", "/servers", serverBody({ name: "SRV-NOVO", operatingSystemId: ids.linux }));
    expect(noEnv.json().error.code).toBe("ENVIRONMENT_INACTIVE");
  });

  it("um servidor com bancos de dados não é eliminado; sem eles, sim", async () => {
    const server = await createServer();
    await createDatabase(server.id);
    ctx.serverRepository.items[0]!.databaseCount = 1;
    expect((await request("DELETE", `/servers/${server.id}`)).json().error.code).toBe("SERVER_IN_USE");

    ctx.serverRepository.items[0]!.databaseCount = 0;
    expect((await request("DELETE", `/servers/${server.id}`)).statusCode).toBe(204);
  });

  it("opções acessíveis a quem vê bancos de dados; a lista exige servers.view", async () => {
    await createServer();
    const reader = tokenFor(ctx.users.reader.id); // perfil Consulta: só servers.view
    expect((await request("GET", "/servers", undefined, reader)).statusCode).toBe(200);
    expect((await request("POST", "/servers", serverBody({ name: "X" }), reader)).statusCode).toBe(403);
    const options = await request("GET", "/servers/options", undefined, reader);
    expect(options.json().data).toEqual([
      expect.objectContaining({ name: "SRV-SQL-01", ipAddress: "10.0.0.10", environment: { name: "Produção", color: "#dc2626" } }),
    ]);
    expect((await request("GET", "/databases", undefined, reader)).statusCode).toBe(403);
  });
});

describe("HTTP /databases", () => {
  it("herda o ambiente do servidor; nome único por servidor; descrição vazia passa a null", async () => {
    const server = await createServer();
    const other = await createServer({ name: "SRV-SQL-02", ipAddress: "10.0.0.11" });
    const database = await createDatabase(server.id);
    const fetched = (await request("GET", `/databases/${database.id}`)).json();
    expect(fetched).toMatchObject({
      server: { name: "SRV-SQL-01", ipAddress: "10.0.0.10" },
      environment: { name: "Produção" },
      dbms: { name: "SQL Server" },
      description: null,
      currentDbmsVersion: null,
      currentOperatingSystem: null,
      services: [],
    });

    const dup = await request("POST", "/databases", { name: "erp", serverId: server.id, dbmsId: ids.sqlServer });
    expect(dup.json().error.code).toBe("DATABASE_NAME_TAKEN");
    // O mesmo nome noutro servidor é permitido
    await createDatabase(other.id);
    // ...mas mudar para o servidor que já tem um "ERP" não
    const moved = await request("POST", "/databases", { name: "CRM", serverId: other.id, dbmsId: ids.sqlServer });
    const crm = moved.json().id as string;
    expect((await request("PATCH", `/databases/${crm}`, { name: "ERP" })).json().error.code).toBe("DATABASE_NAME_TAKEN");

    await ctx.serverRepository.update(server.id, { active: false });
    const inactive = await request("POST", "/databases", { name: "Novo", serverId: server.id, dbmsId: ids.sqlServer });
    expect(inactive.json().error.code).toBe("SERVER_INACTIVE");

    const byEnv = await request("GET", `/databases?environmentId=${ids.production}&sort=server&order=desc`);
    expect(byEnv.json().total).toBe(3);
  });

  it("réplica: falso por omissão, editável, independente do backup e registo na auditoria", async () => {
    const server = await createServer();
    const erp = await createDatabase(server.id);
    expect((await request("GET", `/databases/${erp.id}`)).json().isReplica).toBe(false);

    const created = await request("POST", "/databases", {
      name: "ERP_REPLICA",
      serverId: server.id,
      dbmsId: ids.sqlServer,
      isReplica: true,
    });
    expect(created.json()).toMatchObject({ isReplica: true, isBackup: false });

    const patched = await request("PATCH", `/databases/${erp.id}`, { isReplica: true });
    expect(patched.json()).toMatchObject({ isReplica: true, isBackup: false });
    expect((await request("PATCH", `/databases/${erp.id}`, { isReplica: "sim" })).statusCode).toBe(400);

    await createDatabase(server.id, "CRM");
    const names = async (query: string) =>
      (await request("GET", `/databases?${query}`)).json().data.map((d: { name: string }) => d.name);
    expect(await names("replica=true&sort=name&order=asc")).toEqual(["ERP", "ERP_REPLICA"]);
    expect(await names("replica=false")).toEqual(["CRM"]);
    expect((await names("sort=isReplica&order=asc"))[0]).toBe("CRM");
    expect((await request("GET", "/databases?replica=sim")).statusCode).toBe(400);

    const updates = ctx.auditRepository.entries.filter((e) => e.action === "UPDATE" && e.entityId === erp.id);
    expect(updates[0]).toMatchObject({ before: { isReplica: false }, after: { isReplica: true } });
  });

  it("backup: falso por omissão, editável, filtro na lista e registo na auditoria", async () => {
    const server = await createServer();
    const erp = await createDatabase(server.id);
    expect((await request("GET", `/databases/${erp.id}`)).json().isBackup).toBe(false);

    const created = await request("POST", "/databases", {
      name: "ERP_BACKUP",
      serverId: server.id,
      dbmsId: ids.sqlServer,
      isBackup: true,
    });
    expect(created.json().isBackup).toBe(true);

    const patched = await request("PATCH", `/databases/${erp.id}`, { isBackup: true });
    expect(patched.json().isBackup).toBe(true);
    await request("PATCH", `/databases/${erp.id}`, { isBackup: false });

    const backups = (await request("GET", "/databases?backup=true")).json();
    expect(backups.data.map((item: { name: string }) => item.name)).toEqual(["ERP_BACKUP"]);
    expect((await request("GET", "/databases?backup=false")).json().total).toBe(1);
    expect((await request("GET", "/databases?backup=sim")).statusCode).toBe(400);

    const updates = ctx.auditRepository.entries.filter(
      (entry) => entry.module === "databases" && entry.action === "UPDATE" && entry.entityId === erp.id,
    );
    expect(updates[0]).toMatchObject({ before: { isBackup: false }, after: { isBackup: true } });
  });

  it("histórico de versões do SGBD: a primeira é a atual; marcar outra desmarca a anterior", async () => {
    const database = await createDatabase((await createServer()).id);
    const url = `/databases/${database.id}/dbms-versions`;

    const first = await request("POST", url, { version: "15.0.4", appliedAt: "2024-03-01" });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ version: "15.0.4", isCurrent: true, appliedAt: "2024-03-01T00:00:00.000Z" });

    const second = await request("POST", url, { version: "16.0.1", appliedAt: "2025-06-10", isCurrent: true, notes: "CU12" });
    expect(second.json().isCurrent).toBe(true);
    const list = (await request("GET", url)).json().data as { version: string; isCurrent: boolean }[];
    expect(list.map((entry) => [entry.version, entry.isCurrent])).toEqual([
      ["16.0.1", true],
      ["15.0.4", false],
    ]);
    expect((await request("GET", `/databases/${database.id}`)).json().currentDbmsVersion).toBe("16.0.1");

    // A atual não se desmarca diretamente
    const unset = await request("PATCH", `${url}/${second.json().id}`, { isCurrent: false });
    expect(unset.json().error.code).toBe("CURRENT_VERSION_REQUIRED");

    // Ao eliminar a atual, a mais recente das restantes passa a atual
    expect((await request("DELETE", `${url}/${second.json().id}`)).statusCode).toBe(204);
    expect((await request("GET", `/databases/${database.id}`)).json().currentDbmsVersion).toBe("15.0.4");

    const invalidDate = await request("POST", url, { version: "17", appliedAt: "2025-13-40" });
    expect(invalidDate.json().error.code).toBe("VALIDATION_ERROR");
    const missing = await request("PATCH", `${url}/${crypto.randomUUID()}`, { notes: "x" });
    expect(missing.json().error.code).toBe("DBMS_VERSION_NOT_FOUND");
  });

  it("histórico de versões do SO: referência ao cadastro de SO e SO atual no banco de dados", async () => {
    const database = await createDatabase((await createServer()).id);
    const url = `/databases/${database.id}/os-versions`;
    await request("POST", url, { operatingSystemId: ids.linux, appliedAt: "2023-01-01" });
    const upgrade = await request("POST", url, { operatingSystemId: ids.windows, isCurrent: true });
    expect(upgrade.json()).toMatchObject({ operatingSystem: { name: "Windows Server", version: "2022" }, isCurrent: true });
    expect((await request("GET", `/databases/${database.id}`)).json().currentOperatingSystem).toMatchObject({
      name: "Windows Server",
    });

    await ctx.operatingSystemRepository.update(ids.linux, { active: false });
    const blocked = await request("POST", url, { operatingSystemId: ids.linux });
    expect(blocked.json().error.code).toBe("OPERATING_SYSTEM_INACTIVE");
  });

  it("serviços associados: sem duplicados, com notas, e filtro da lista por serviço", async () => {
    const database = await createDatabase((await createServer()).id);
    const url = `/databases/${database.id}/services`;
    expect((await request("POST", url, { serviceId: ids.backup, notes: "Diário às 02:00" })).statusCode).toBe(201);
    expect((await request("POST", url, { serviceId: ids.agent })).statusCode).toBe(201);
    expect((await request("POST", url, { serviceId: ids.backup })).json().error.code).toBe("DATABASE_SERVICE_EXISTS");

    const patched = await request("PATCH", `${url}/${ids.agent}`, { notes: "Jobs de manutenção" });
    expect(patched.json()).toMatchObject({ service: { name: "SQL Server Agent" }, notes: "Jobs de manutenção" });
    const list = (await request("GET", url)).json().data as { service: { name: string } }[];
    expect(list.map((entry) => entry.service.name)).toEqual(["Backup", "SQL Server Agent"]);

    expect((await request("GET", `/databases?serviceId=${ids.agent}`)).json().total).toBe(1);
    expect((await request("DELETE", `${url}/${ids.agent}`)).statusCode).toBe(204);
    expect((await request("GET", `/databases?serviceId=${ids.agent}`)).json().total).toBe(0);
    expect((await request("GET", `/databases/${database.id}`)).json().services).toEqual([{ id: ids.backup, name: "Backup" }]);
  });

  it("bases de dados da instância: nome único por banco de dados, contagem e pesquisa na lista", async () => {
    const server = await createServer();
    const database = await createDatabase(server.id);
    const other = await createDatabase(server.id, "CRM");
    const url = `/databases/${database.id}/hosted-databases`;

    const sales = await request("POST", url, { name: "Vendas", notes: "Faturação" });
    expect(sales.statusCode).toBe(201);
    expect(sales.json()).toMatchObject({ name: "Vendas", notes: "Faturação", createdBy: { id: ctx.users.admin.id } });
    await request("POST", url, { name: "Armazem" });
    expect((await request("POST", url, { name: "VENDAS" })).json().error.code).toBe("HOSTED_DATABASE_NAME_TAKEN");
    // O mesmo nome noutro banco de dados é permitido
    expect((await request("POST", `/databases/${other.id}/hosted-databases`, { name: "Vendas" })).statusCode).toBe(201);

    const list = (await request("GET", url)).json().data as { name: string }[];
    expect(list.map((entry) => entry.name)).toEqual(["Armazem", "Vendas"]);
    expect((await request("GET", `/databases/${database.id}`)).json().hostedDatabaseCount).toBe(2);

    const renamed = await request("PATCH", `${url}/${sales.json().id}`, { name: "Vendas2026", notes: "" });
    expect(renamed.json()).toMatchObject({ name: "Vendas2026", notes: null });
    expect((await request("PATCH", `${url}/${sales.json().id}`, { name: "armazem" })).json().error.code).toBe(
      "HOSTED_DATABASE_NAME_TAKEN",
    );
    // A pesquisa da lista encontra o banco de dados pelo nome de uma base de dados
    const found = (await request("GET", "/databases?q=vendas2026")).json().data as { name: string }[];
    expect(found.map((item) => item.name)).toEqual(["ERP"]);

    expect((await request("DELETE", `${url}/${sales.json().id}`)).statusCode).toBe(204);
    const missing = await request("DELETE", `${url}/${sales.json().id}`);
    expect(missing.json().error.code).toBe("HOSTED_DATABASE_NOT_FOUND");
    expect((await request("POST", url, { name: "  " })).json().error.code).toBe("VALIDATION_ERROR");
  });

  it("bases de dados da instância: uma ou mais aplicações, ativas, sem repetidas e auditadas", async () => {
    const server = await createServer();
    const database = await createDatabase(server.id);
    const url = `/databases/${database.id}/hosted-databases`;
    const app = async (name: string, active = true) =>
      (await request("POST", "/applications", { name, active })).json() as { id: string; name: string };
    const portal = await app("Portal");
    const crm = await app("CRM");
    const old = await app("Antiga", false);

    const created = await request("POST", url, { name: "Vendas", applicationIds: [portal.id, crm.id, portal.id] });
    expect(created.statusCode).toBe(201);
    // Ordenadas pelo nome, sem repetidas
    expect(created.json().applications).toEqual([
      { id: crm.id, name: "CRM" },
      { id: portal.id, name: "Portal" },
    ]);
    const id: string = created.json().id;
    expect((await request("POST", url, { name: "Sem apps" })).json().applications).toEqual([]);

    // Aplicação inativa ou inexistente não pode ser escolhida
    expect((await request("PATCH", `${url}/${id}`, { applicationIds: [old.id] })).json().error.code).toBe(
      "APPLICATION_INACTIVE",
    );
    expect(
      (await request("PATCH", `${url}/${id}`, { applicationIds: ["00000000-0000-4000-8000-000000000000"] })).json().error
        .code,
    ).toBe("APPLICATION_NOT_FOUND");

    // Substitui a lista; mudar só as notas mantém as aplicações
    const updated = await request("PATCH", `${url}/${id}`, { applicationIds: [portal.id] });
    expect(updated.json().applications).toEqual([{ id: portal.id, name: "Portal" }]);
    expect((await request("PATCH", `${url}/${id}`, { notes: "x" })).json().applications).toHaveLength(1);

    const audit = ctx.auditRepository.entries.filter((entry) => entry.module === "databases" && entry.action === "UPDATE");
    expect(audit[0]?.after).toMatchObject({ applications: [{ name: "Portal" }] });

    // Uma aplicação associada a bases de dados não é eliminada
    ctx.applicationRepository.dependents.set(portal.id, 1);
    expect((await request("DELETE", `/applications/${portal.id}`)).json().error.code).toBe("APPLICATION_IN_USE");
  });

  it("exporta todos os bancos filtrados (sem paginação), pela ordem da lista, com as bases de dados", async () => {
    const server = await createServer();
    const other = await createServer({ name: "SRV-SQL-02", ipAddress: "10.0.0.11" });
    const erp = await createDatabase(server.id, "ERP");
    const crm = await createDatabase(server.id, "CRM");
    const hr = await createDatabase(other.id, "RH");
    const portal = (await request("POST", "/applications", { name: "Portal" })).json() as { id: string };
    await request("POST", `/databases/${erp.id}/hosted-databases`, { name: "Vendas", applicationIds: [portal.id] });
    await request("POST", `/databases/${erp.id}/hosted-databases`, { name: "Compras" });
    await request("POST", `/databases/${hr.id}/hosted-databases`, { name: "Salarios" });

    const all = await request("GET", "/databases/export?sort=name&order=desc");
    expect(all.statusCode).toBe(200);
    const body = all.json() as { total: number; data: { name: string; hostedDatabases: { name: string; applications: { name: string }[] }[] }[] };
    expect(body.total).toBe(3);
    expect(body.data.map((row) => row.name)).toEqual(["RH", "ERP", "CRM"]);
    expect(body.data[1]?.hostedDatabases.map((entry) => entry.name)).toEqual(["Compras", "Vendas"]);
    expect(body.data[1]?.hostedDatabases[1]?.applications).toEqual([{ id: portal.id, name: "Portal" }]);
    expect(body.data[2]?.hostedDatabases).toEqual([]);

    // Os mesmos filtros e pesquisa da lista; limit/offset não se aplicam
    const filtered = (await request("GET", `/databases/export?serverId=${server.id}&q=erp&limit=1`)).json();
    expect(filtered.data.map((row: { id: string }) => row.id)).toEqual([erp.id]);
    expect(crm.id).toBeTruthy();

    // Exportar exige databases.view
    const reader = tokenFor(ctx.users.reader.id);
    expect((await request("GET", "/databases/export", undefined, reader)).statusCode).toBe(403);
  });

  it("sublistas exigem databases.edit para alterar; a auditoria regista com o nome do banco de dados", async () => {
    const database = await createDatabase((await createServer()).id);
    const reader = tokenFor(ctx.users.reader.id);
    const denied = await request("POST", `/databases/${database.id}/dbms-versions`, { version: "1" }, reader);
    expect(denied.statusCode).toBe(403);

    await request("POST", `/databases/${database.id}/dbms-versions`, { version: "16.0.1" });
    await request("POST", `/databases/${database.id}/services`, { serviceId: ids.backup });
    const labels = ctx.auditRepository.entries.filter((entry) => entry.module === "databases").map((entry) => entry.entityLabel);
    expect(labels).toEqual(["ERP", "ERP · SQL Server 16.0.1", "ERP · Backup"]);

    expect((await request("DELETE", `/databases/${database.id}`)).statusCode).toBe(204);
    expect(ctx.databaseRepository.dbmsVersionItems).toHaveLength(0);
    expect(ctx.databaseRepository.serviceItems).toHaveLength(0);
  });
});
