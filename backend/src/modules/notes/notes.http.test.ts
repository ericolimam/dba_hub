import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { READ_ONLY_PROFILE, buildTestApp, makeUser, testUsers, tokenFor } from "../../test/helpers.js";

const VIEWER_PROFILE = {
  ...READ_ONLY_PROFILE,
  permissions: [{ module: "databases", canView: true, canCreate: false, canEdit: false, canDelete: false }],
};
// Edita e elimina bancos de dados, mas não é Administrador: não manda nas notas dos outros
const EDITOR_PROFILE = {
  ...READ_ONLY_PROFILE,
  permissions: [{ module: "databases", canView: true, canCreate: true, canEdit: true, canDelete: true }],
};
const ana = makeUser({ id: "bbbbbbbb-0000-4000-8000-000000000001", email: "ana@test.local", name: "Ana", profile: VIEWER_PROFILE });
const rui = makeUser({ id: "bbbbbbbb-0000-4000-8000-000000000002", email: "rui@test.local", name: "Rui", profile: EDITOR_PROFILE });

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
let users: ReturnType<typeof testUsers>;
let url: string;

beforeEach(async () => {
  users = testUsers();
  ctx = await buildTestApp({ authRepository: new InMemoryAuthRepository([...Object.values(users), ana, rui]) });
  const admin = users.admin.id;
  const vendor = await ctx.vendorRepository.create({ name: "Oracle", logoId: null, active: true }, admin);
  const environment = await ctx.environmentRepository.create({ name: "Produção", color: "#dc2626", active: true }, admin);
  const os = await ctx.operatingSystemRepository.create(
    { name: "Oracle Linux", version: "9.6", vendorId: vendor.id, logoId: null, active: true },
    admin,
  );
  const dbms = await ctx.dbmsRepository.create({ name: "MySQL", vendorId: vendor.id, logoId: null, active: true }, admin);
  const server = await ctx.serverRepository.create(
    {
      name: "SRV-01",
      ipAddress: "10.0.0.1",
      environmentId: environment.id,
      operatingSystemId: os.id,
      cpuCount: 2,
      coresPerSocket: 2,
      infraType: "CLOUD",
      active: true,
    },
    admin,
  );
  const database = await ctx.databaseRepository.create(
    { name: "ERP", serverId: server.id, dbmsId: dbms.id, description: null, isBackup: false, isReplica: false, active: true },
    admin,
  );
  url = `/databases/${database.id}/notes`;
});

afterEach(async () => {
  await ctx.app.close();
});

type Method = "GET" | "POST" | "PATCH" | "DELETE";
const as = (userId: string, method: Method, path: string, payload?: object) =>
  ctx.app.inject({ method, url: path, headers: tokenFor(userId), ...(payload && { payload }) });
const add = async (userId: string, content: string) => {
  const response = await as(userId, "POST", url, { content });
  expect(response.statusCode).toBe(201);
  return response.json() as { id: string; createdAt: string };
};

describe("notas dos bancos de dados", () => {
  it("quem vê bancos de dados adiciona notas; a mais recente vem primeiro", async () => {
    await add(ana.id, "  Primeira nota  ");
    await add(rui.id, "Segunda");

    const notes = (await as(ana.id, "GET", url)).json().data;
    expect(notes).toMatchObject([
      { content: "Segunda", createdBy: { name: "Rui" }, editedAt: null, canManage: false },
      { content: "Primeira nota", createdBy: { name: "Ana" }, canManage: true },
    ]);

    expect((await as(ana.id, "POST", url, { content: "   " })).statusCode).toBe(400);
    expect((await as(ana.id, "POST", url, { content: "x".repeat(4001) })).statusCode).toBe(400);
    const missing = await as(ana.id, "POST", "/databases/cccccccc-0000-4000-8000-000000000001/notes", { content: "x" });
    expect(missing.json().error.code).toBe("DATABASE_NOT_FOUND");
    // Sem databases.view não há acesso às notas nem ao sino
    expect((await as(users.reader.id, "GET", url)).statusCode).toBe(403);
    expect((await as(users.reader.id, "POST", url, { content: "x" })).statusCode).toBe(403);
    expect((await as(users.reader.id, "GET", "/notifications")).statusCode).toBe(403);
  });

  it("só o dono ou um Administrador edita e elimina; tudo fica na auditoria", async () => {
    const note = await add(ana.id, "Da Ana");

    for (const response of [
      await as(rui.id, "PATCH", `${url}/${note.id}`, { content: "Alterada" }),
      await as(rui.id, "DELETE", `${url}/${note.id}`),
    ]) {
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe("NOTE_NOT_OWNER");
    }
    expect((await as(ana.id, "GET", url)).json().data[0].content).toBe("Da Ana");

    const own = await as(ana.id, "PATCH", `${url}/${note.id}`, { content: "Da Ana, corrigida" });
    expect(own.json()).toMatchObject({ content: "Da Ana, corrigida", createdBy: { name: "Ana" } });
    expect(own.json().editedAt).not.toBeNull();

    const byAdmin = await as(users.admin.id, "PATCH", `${url}/${note.id}`, { content: "Revista" });
    expect(byAdmin.json()).toMatchObject({ content: "Revista", createdBy: { name: "Ana" }, canManage: true });
    expect((await as(users.admin.id, "DELETE", `${url}/${note.id}`)).statusCode).toBe(204);
    expect((await as(ana.id, "DELETE", `${url}/${note.id}`)).json().error.code).toBe("NOTE_NOT_FOUND");

    const other = await add(ana.id, "Outra");
    expect((await as(ana.id, "DELETE", `${url}/${other.id}`)).statusCode).toBe(204);

    const entries = ctx.auditRepository.entries.filter((entry) => entry.entityId === note.id);
    expect(entries.map((entry) => [entry.action, entry.userId])).toEqual([
      ["CREATE", ana.id],
      ["UPDATE", ana.id],
      ["UPDATE", users.admin.id],
      ["DELETE", users.admin.id],
    ]);
    expect(entries[0]).toMatchObject({ module: "databases", entityLabel: "ERP · Nota" });
  });

  it("sino: cada utilizador limpa só as suas notificações, até à última nota que viu", async () => {
    const first = await add(ana.id, "Um");
    const second = await add(ana.id, "Dois");
    const total = async (userId: string) => (await as(userId, "GET", "/notifications")).json().total;

    const inbox = (await as(rui.id, "GET", "/notifications")).json();
    expect(inbox).toMatchObject({ total: 2, data: [{ content: "Dois", database: { name: "ERP" } }, { content: "Um" }] });

    // Uma nota que chega depois de abrir o sino continua por ver
    await add(ana.id, "Três");
    expect((await as(rui.id, "POST", "/notifications/seen", { until: second.createdAt })).statusCode).toBe(204);
    expect((await as(rui.id, "GET", "/notifications")).json()).toMatchObject({ total: 1, data: [{ content: "Três" }] });
    expect(await total(users.admin.id)).toBe(3);

    // Não anda para trás e não aceita datas inválidas
    await as(rui.id, "POST", "/notifications/seen", { until: first.createdAt });
    expect(await total(rui.id)).toBe(1);
    expect((await as(rui.id, "POST", "/notifications/seen", { until: "ontem" })).statusCode).toBe(400);

    // Uma nota eliminada deixa de notificar
    const removed = await add(ana.id, "Quatro");
    expect(await total(rui.id)).toBe(2);
    await as(ana.id, "DELETE", `${url}/${removed.id}`);
    expect(await total(rui.id)).toBe(1);
  });
});
