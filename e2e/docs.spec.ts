import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers";

test("roda dentada: documentação da arquitetura (com PDF) e da API", async ({ page }) => {
  await page.goto("/");

  // ---- Menu da roda dentada ----
  await page.getByRole("button", { name: "Documentação técnica" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText(["Arquitetura técnica", "API"]);
  await menu.getByRole("menuitem", { name: "Arquitetura técnica" }).click();

  // ---- Arquitetura ----
  await expect(page).toHaveURL(/\/docs\/architecture$/);
  await expect(page.getByRole("heading", { level: 1, name: "Arquitetura do DBA Hub" })).toBeVisible();
  const contents = page.getByRole("navigation", { name: "Conteúdo" });
  await expect(contents.getByRole("link")).toHaveCount(11);
  // Versões lidas do package.json e tabelas do Prisma
  await expect(page.getByRole("region", { name: /Tecnologias/ }).getByRole("row", { name: /Fastify/ }).first()).toBeVisible();
  const data = page.getByRole("region", { name: /Modelo de dados/ });
  await expect(data.getByRole("row", { name: /databases .*is_backup/ })).toBeVisible();
  await contents.getByRole("link", { name: /Modelo de dados/ }).click();
  await expect(page).toHaveURL(/#data$/);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^arquitetura-do-dba-hub-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(fs.readFileSync(await download.path()).subarray(0, 5).toString()).toBe("%PDF-");

  // ---- API ----
  await page.getByRole("button", { name: "Documentação técnica" }).click();
  await page.getByRole("menuitem", { name: "API" }).click();
  await expect(page).toHaveURL(/\/docs\/api$/);
  await expect(page.getByRole("heading", { level: 1, name: "Documentação da API" })).toBeVisible();

  const search = page.getByRole("searchbox", { name: /Pesquisar/ });
  await search.fill("hosted-databases");
  await expect(page.getByText(/^4 de \d+ operações$/)).toBeVisible();
  await search.fill("/databases");
  const create = page.locator("#api-databases").getByRole("button", { name: /^post \/databases criar/i });
  await create.click();
  const panel = page.locator("#api-databases [data-slot=collapsible-content]").first();
  await expect(panel).toContainText("Instâncias · Criar");
  await expect(panel.getByRole("row", { name: /isBackup boolean Não Por omissão: false/ })).toBeVisible();
  await expectAccessible(page, "documentação da API com uma operação aberta");

  // Especificação OpenAPI descarregável
  const spec = await (await page.request.get("/api/proxy/docs/openapi")).json();
  expect(spec.openapi).toBe("3.1.0");
  expect(spec.paths["/databases"].get["x-permissions"]).toEqual(["databases.view"]);
});
