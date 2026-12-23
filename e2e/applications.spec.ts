import { expect, test } from "@playwright/test";
import { expectRows, purge, sheet, uniqueName } from "./helpers";

const APP = uniqueName("Aplicacao");

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: "e2e/.auth/admin.json" });
  await purge(page, "/applications", "E2E Aplicacao");
  await page.close();
});

test("aplicações: menu Cadastros, criar, editar, eliminar e auditoria", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "Aplicações" });
  // O grupo Cadastros pode estar fechado
  if (!(await link.isVisible())) await page.getByRole("button", { name: "Cadastros" }).click();
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Aplicações" })).toBeVisible();

  // ---- Criar ----
  await page.getByRole("button", { name: "Nova aplicação" }).click();
  await page.locator("#application-name").fill(APP);
  await page.locator("#application-description").fill("Aplicação de teste");
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page)).toBeHidden();
  await expectRows(page, APP, 1);
  await expect(page.locator("main tbody tr").first()).toContainText("Aplicação de teste");

  // ---- Nome repetido ----
  await page.getByRole("button", { name: "Nova aplicação" }).click();
  await page.locator("#application-name").fill(APP.toUpperCase());
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page).getByText("Já existe uma aplicação com este nome.")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Cancelar" }).click();
  await expect(sheet(page)).toBeHidden();

  // ---- Editar ----
  await page.locator("main tbody tr").filter({ hasText: APP }).getByRole("button", { name: "Editar" }).click();
  await page.locator("#application-description").fill("Descrição alterada");
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.locator("main tbody tr").filter({ hasText: APP })).toContainText("Descrição alterada");

  // ---- Eliminar ----
  await page.locator("main tbody tr").filter({ hasText: APP }).getByRole("button", { name: "Eliminar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expectRows(page, APP, 0);

  // ---- Auditoria ----
  const audit = await page.request.get(`/api/proxy/audit?module=applications&q=${encodeURIComponent(APP)}&limit=10`);
  expect(audit.status()).toBe(200);
  const actions = ((await audit.json()).data as { action: string }[]).map((entry) => entry.action).sort();
  expect(actions).toEqual(["CREATE", "DELETE", "UPDATE"]);
});
