import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { expectRows, purge, search, uniqueName } from "./helpers";

// Registos próprios (o admin e a base de dados são reais): um servidor com dois bancos de dados
const TOKEN = uniqueName("XLS").replace(/ /g, "-");
const SERVER = `E2E-SRV-${TOKEN}`;
const FIRST = `E2E XLS A ${TOKEN}`;
const SECOND = `E2E XLS B ${TOKEN}`;

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: "e2e/.auth/admin.json" });
  await purge(page, "/databases", "E2E XLS");
  await purge(page, "/servers", "E2E-SRV-E2E-XLS");
  await page.close();
});

async function firstOption(page: Page, resource: string, name?: RegExp) {
  const options = (await (await page.request.get(`/api/proxy${resource}/options`)).json()).data as {
    id: string;
    name: string;
    version?: string;
  }[];
  const option = options.find((item) => !name || name.test(`${item.name} ${item.version ?? ""}`)) ?? options[0];
  expect(option, `opção em ${resource}`).toBeTruthy();
  return option!;
}

/** Escolhe uma das listas do botão "Exportar para Excel" e lê a primeira folha do ficheiro descarregado. */
async function exportSheet(page: Page, option: string) {
  await page.getByRole("button", { name: "Exportar para Excel" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: new RegExp(option) }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^bancos-de-dados-.*\.xlsx$/);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await file.path());
  const worksheet = workbook.worksheets[0]!;
  const rows: string[][] = [];
  worksheet.eachRow((row) => rows.push((row.values as unknown[]).slice(1).map((value) => (value == null ? "" : String(value)))));
  return { name: worksheet.name, header: rows[0] ?? [], rows: rows.slice(1), file: file.suggestedFilename() };
}

test("bancos de dados: exportar para Excel as duas listas, de acordo com a pesquisa", async ({ page }) => {
  // ---- Dados ----
  const environment = await firstOption(page, "/environments", /Produção/);
  const os = await firstOption(page, "/operating-systems");
  const dbms = await firstOption(page, "/dbms", /SQL Server/);
  const server = await page.request.post("/api/proxy/servers", {
    data: { name: SERVER, ipAddress: "10.123.9.9", environmentId: environment.id, operatingSystemId: os.id, cpuCount: 1, coresPerSocket: 4, infraType: "ON_PREM" },
  });
  expect(server.status()).toBe(201);
  const serverId = (await server.json()).id as string;
  const create = async (name: string, isBackup: boolean) => {
    const response = await page.request.post("/api/proxy/databases", { data: { name, serverId, dbmsId: dbms.id, isBackup } });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  const first = await create(FIRST, true);
  await create(SECOND, false);
  for (const name of ["Vendas", "Compras"]) {
    expect((await page.request.post(`/api/proxy/databases/${first}/hosted-databases`, { data: { name } })).status()).toBe(201);
  }

  // ---- Lista de bancos de dados: os dois que correspondem à pesquisa ----
  await page.goto("/databases");
  await expectRows(page, TOKEN, 2);
  const databases = await exportSheet(page, "Lista de bancos de dados");
  expect(databases.name).toBe("Bancos de dados");
  expect(databases.header.slice(0, 5)).toEqual(["Banco de dados", "Servidor", "Endereço IP", "Ambiente", "SGBD"]);
  expect(databases.rows.map((row) => row[0])).toEqual([FIRST, SECOND]);
  expect(databases.rows[0]).toEqual(expect.arrayContaining([SERVER, "10.123.9.9", environment.name, dbms.name, "Sim"]));
  expect(databases.rows[0]?.[databases.header.indexOf("Bases de dados")]).toBe("2");
  await expect(page.getByText("Ficheiro exportado com 2 linhas.")).toBeVisible();

  // ---- Lista de bases de dados: uma linha por base; o banco sem bases não aparece ----
  const hosted = await exportSheet(page, "Lista de bases de dados");
  expect(hosted.name).toBe("Bases de dados");
  expect(hosted.header.slice(0, 4)).toEqual(["Ambiente", "Nome da base", "Banco de dados", "SGBD"]);
  expect(hosted.rows.map((row) => [row[1], row[2]])).toEqual([
    ["Compras", FIRST],
    ["Vendas", FIRST],
  ]);

  // ---- Segue a pesquisa: só o segundo banco, que não tem bases ----
  await expectRows(page, SECOND, 1);
  const onlySecond = await exportSheet(page, "Lista de bancos de dados");
  expect(onlySecond.rows.map((row) => row[0])).toEqual([SECOND]);
  await page.getByRole("button", { name: "Exportar para Excel" }).click();
  await page.getByRole("menuitem", { name: /Lista de bases de dados/ }).click();
  await expect(page.getByText("Não há registos para exportar com os filtros atuais.")).toBeVisible();
  await search(page, "");
});
