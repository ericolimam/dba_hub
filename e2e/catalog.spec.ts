import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { expectAccessible, expectRows, pick, purge, search, sheet, uniqueName, withDefaultColumns } from "./helpers";

const SERVER = uniqueName("SRV").replace(/ /g, "-");
const DATABASE = uniqueName("ERP");
// Serviço próprio: os do seed podem ter sido alterados ou eliminados na base de dados em uso
const SERVICE = uniqueName("Servico");
// Aplicação associada a uma das bases de dados (prefixo diferente do teste das aplicações)
const APPLICATION = uniqueName("AppCatalogo");

let restoreColumns: Awaited<ReturnType<typeof withDefaultColumns>> | undefined;

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: "e2e/.auth/admin.json" });
  restoreColumns = await withDefaultColumns(page, ["/databases", "/servers"]);
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: "e2e/.auth/admin.json" });
  await restoreColumns?.(page);
  await purge(page, "/databases", "E2E ERP");
  await purge(page, "/servers", "E2E-SRV");
  await purge(page, "/services", "E2E Servico");
  // Depois dos bancos de dados: as bases de dados (e as suas ligações) já foram apagadas
  await purge(page, "/applications", "E2E AppCatalogo");
  await page.close();
});

test("catálogo: servidor, banco de dados, sublistas, lista e dashboard", async ({ page }) => {
  const service = await page.request.post("/api/proxy/services", { data: { name: SERVICE } });
  expect(service.status()).toBe(201);
  const application = await page.request.post("/api/proxy/applications", { data: { name: APPLICATION } });
  expect(application.status()).toBe(201);

  // Dashboard antes, para comparar
  await page.goto("/");
  const tile = (label: string) => page.getByRole("link", { name: new RegExp(`^${label}`) });
  const value = async (label: string) => Number((await tile(label).locator(".text-3xl").textContent())?.replace(/\D/g, ""));
  await expect(tile("Bancos de dados")).toBeVisible();
  const before = { databases: await value("Bancos de dados"), hosted: await value("Bases de dados hospedadas") };

  // ---- Servidor ----
  await page.goto("/servers");
  await page.getByRole("button", { name: "Novo servidor" }).click();
  await page.locator("#server-name").fill(SERVER);
  await page.locator("#server-ipAddress").fill("10.0.0.999");
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Endereço IP inválido.")).toBeVisible();
  await page.locator("#server-ipAddress").fill("10.123.0.7");
  await pick(page, "#server-environment", /^Produção$/);
  await pick(page, "#server-os", /Windows Server\s*2022/);
  await page.locator("#server-cpuCount").fill("2");
  await page.locator("#server-coresPerSocket").fill("12");
  await expect(page.getByText("2 × 12 = 24 cores no total")).toBeVisible();
  await page.locator("#server-infra-CLOUD").click();
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page)).toBeHidden();
  await expectRows(page, SERVER, 1);
  await expect(page.locator("main tbody tr").first()).toContainText("Cloud");

  // ---- Banco de dados ----
  await page.goto("/databases");
  await page.getByRole("button", { name: "Novo banco de dados" }).click();
  await page.locator("#database-name").fill(DATABASE);
  await pick(page, "#database-server", new RegExp(SERVER));
  await expect(sheet(page).getByText("Produção", { exact: true })).toBeVisible(); // ambiente herdado
  await pick(page, "#database-dbms", /SQL Server/);
  const backup = sheet(page).getByRole("checkbox", { name: "Backup" });
  await expect(backup).not.toBeChecked();
  await backup.click();
  await expect(backup).toBeChecked();
  const replica = sheet(page).getByRole("checkbox", { name: "Réplica" });
  await expect(replica).not.toBeChecked();
  await replica.click();
  await expect(replica).toBeChecked();
  await sheet(page).getByRole("button", { name: "Guardar" }).click();

  // Reabre no separador "Bases de dados"
  await expect(sheet(page).getByRole("tab", { name: /Bases de dados/, selected: true })).toBeVisible();
  await sheet(page).getByRole("button", { name: "Adicionar base de dados" }).click();
  for (const name of ["Vendas", "Compras"]) {
    await page.locator("#hosted-database-name").fill(name);
    if (name === "Vendas") {
      // Uma ou mais aplicações por base de dados
      const applications = page.locator("#hosted-database-applications");
      await applications.click();
      await applications.fill(APPLICATION.toLowerCase());
      await page.getByRole("option", { name: APPLICATION }).click();
      await page.locator("#hosted-database-name").click(); // fecha a lista
    }
    await sheet(page).getByRole("button", { name: "Guardar" }).click();
    await expect(sheet(page).locator("tbody").getByText(name, { exact: true })).toBeVisible();
  }
  await expect(sheet(page).locator("tbody tr").filter({ hasText: "Vendas" })).toContainText(APPLICATION);
  await expect(sheet(page).locator("tbody tr").filter({ hasText: "Compras" })).not.toContainText(APPLICATION);
  await page.locator("#hosted-database-name").fill("vendas");
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Já existe uma base de dados com este nome neste banco de dados.")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Fechar" }).first().click();

  // Versões do SGBD: a nova atual substitui a anterior
  await sheet(page).getByRole("tab", { name: "Versões do SGBD" }).click();
  for (const [version, date] of [["15.0.4", "2024-03-01"], ["16.0.1", "2025-06-10"]]) {
    await sheet(page).getByRole("button", { name: "Adicionar versão" }).click();
    await page.locator("#dbms-version-subject").fill(version!);
    await page.locator("#dbms-version-applied").fill(date!);
    await sheet(page).getByRole("button", { name: "Guardar" }).click();
    await expect(sheet(page).locator("tbody").getByText(version!)).toBeVisible();
  }
  const current = sheet(page).locator("tbody tr").filter({ hasText: "Atual" });
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("16.0.1");

  // Serviço associado (criado aqui pela API)
  await sheet(page).getByRole("tab", { name: "Serviços" }).click();
  await sheet(page).getByRole("button", { name: "Associar serviço" }).click();
  await pick(page, "#database-service", SERVICE);
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page).locator("tbody").getByText(SERVICE)).toBeVisible();
  await sheet(page).getByRole("button", { name: "Fechar" }).last().click();
  await expect(sheet(page)).toBeHidden();

  // ---- Lista: colunas, pop-up das bases de dados e pesquisa por base de dados ----
  await expectRows(page, DATABASE, 1);
  const row = page.locator("main tbody tr").filter({ hasText: DATABASE });
  await expect(row).toContainText("16.0.1");
  await expect(row).toContainText("Backup");
  // Marcado como backup: aparece na lista filtrada por backup e não na dos restantes
  const names = async (backupFilter: string) =>
    ((await (await page.request.get(`/api/proxy/databases?backup=${backupFilter}&q=${encodeURIComponent(DATABASE)}`)).json())
      .data as { name: string }[]).map((item) => item.name);
  expect(await names("true")).toContain(DATABASE);
  expect(await names("false")).not.toContain(DATABASE);
  const saved = await (await page.request.get(`/api/proxy/databases?q=${encodeURIComponent(DATABASE)}`)).json();
  expect(saved.data[0].isReplica).toBe(true);
  await expect(row.getByText("Réplica", { exact: true })).toBeVisible();
  // Filtro "Réplica" do painel
  await page.getByRole("button", { name: /^Filtrar/ }).click();
  for (const [option, count] of [["Não", 0], ["Sim", 1]] as const) {
    await sheet(page).getByRole("button", { name: /^Réplica/ }).click();
    await sheet(page).getByRole("button", { name: option, exact: true }).click();
    await expect(page.locator("main tbody tr").filter({ hasText: DATABASE })).toHaveCount(count);
  }
  await sheet(page).getByRole("button", { name: "Limpar" }).click();
  await sheet(page).getByRole("button", { name: "Fechar" }).click();
  await expect(sheet(page)).toBeHidden();
  await row.getByRole("button", { name: `2 bases de dados em ${DATABASE}` }).hover();
  const popup = page.locator('[data-slot="hover-card-content"]');
  await expect(popup).toContainText("Bases de dados hospedadas");
  await expect(popup.locator("li")).toHaveText(["Compras", "Vendas"]);
  await page.mouse.move(5, 5);
  await search(page, "compras");
  await expect(page.locator("main tbody tr").filter({ hasText: DATABASE })).toHaveCount(1);

  // ---- Servidor em uso não é eliminado ----
  await page.goto("/servers");
  await expectRows(page, SERVER, 1);
  await page.locator("main tbody tr").filter({ hasText: SERVER }).getByRole("button", { name: "Eliminar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText("O servidor tem bancos de dados. Inative-o em vez de o eliminar.")).toBeVisible();

  // ---- Dashboard reflete o novo banco de dados ----
  // "Pelo menos": a base de dados é partilhada e outros utilizadores podem estar a registar dados
  await page.goto("/");
  await expect.poll(() => value("Bancos de dados")).toBeGreaterThanOrEqual(before.databases + 1);
  expect(await value("Bases de dados hospedadas")).toBeGreaterThanOrEqual(before.hosted + 2);
  const versions = page.locator("table", { has: page.locator("caption", { hasText: "Versões do SGBD em uso" }) });
  // A versão conta nos dados; no gráfico pode juntar-se em "Outros" quando há mais de 10 versões reais
  const stats = await (await page.request.get("/api/proxy/dashboard")).json();
  expect(
    (stats.databases.dbmsVersions as { dbms: { name: string }; version: string | null }[]).some(
      (item) => item.dbms.name === "SQL Server" && item.version === "16.0.1",
    ),
  ).toBe(true);
  const firstVersion = versions.locator("tbody tr").first();
  await firstVersion.focus();
  await expect(versions.getByRole("tooltip")).toBeVisible();

  // ---- Infraestrutura: o serviço mostra o servidor no ambiente Produção ----
  await page.goto("/infrastructure");
  await expect(page.getByText("Escolha um serviço ou uma aplicação para ver o diagrama")).toBeVisible();
  const combobox = page.getByRole("combobox", { name: "Serviço", exact: true });
  await combobox.click();
  await combobox.fill(SERVICE.toLowerCase());
  await page.getByRole("option", { name: SERVICE }).click();
  await expect(page).toHaveURL(/[?&]service=/);
  const node = page.getByRole("region", { name: "Produção" }).getByRole("button", { name: new RegExp(`^${SERVER}`) });
  await expect(node).toContainText("10.123.0.7");
  await expect(node).toContainText("Windows Server");
  await expect(node).toContainText(`SQL Server 16.0.1 · ${DATABASE}`);
  await expect(node).toContainText("2 bases hospedadas");
  // O banco de dados foi marcado como backup: etiqueta por baixo da imagem do servidor
  await expect(node.getByText("Backup", { exact: true })).toBeVisible();
  await node.hover();
  await expect(popup).toContainText(SERVER);
  await expect(popup.locator("li")).toHaveText(["Compras", "Vendas"]);
  await page.mouse.move(5, 5);
  await expect(popup).toBeHidden();
  await expectAccessible(page, "diagrama de infraestrutura");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^infraestrutura-e2e-servico-\d+-\d{4}-\d{2}-\d{2}\.pdf$/);
  const pdf = await download.path();
  expect(fs.readFileSync(pdf).subarray(0, 5).toString()).toBe("%PDF-");

  // ---- Infraestrutura por aplicação: o servidor com o nome da base associada ----
  const appCombobox = page.getByRole("combobox", { name: "Aplicação", exact: true });
  await appCombobox.click();
  await appCombobox.fill(APPLICATION.toLowerCase());
  await page.getByRole("option", { name: APPLICATION }).click();
  await expect(page).toHaveURL(/[?&]application=/);
  await expect(page).not.toHaveURL(/[?&]service=/);
  await expect(combobox).toHaveValue("");
  const appNode = page.getByRole("region", { name: "Produção" }).getByRole("button", { name: new RegExp(`^${SERVER}`) });
  await expect(appNode).toContainText("1 base da aplicação");
  await expect(appNode).toContainText("Vendas");
  await expect(appNode).not.toContainText("Compras");
  await expectAccessible(page, "diagrama de infraestrutura por aplicação");
});
