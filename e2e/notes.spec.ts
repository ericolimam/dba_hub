import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, purge, search, sheet, uniqueName } from "./helpers";

const SERVER = uniqueName("NOTAS SRV").replace(/ /g, "-");
const DATABASE = uniqueName("NOTAS");

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: "e2e/.auth/admin.json" });
  await purge(page, "/databases", "E2E NOTAS");
  await purge(page, "/servers", "E2E-NOTAS-SRV");
  await page.close();
});

async function createDatabase(page: Page) {
  const first = async (path: string) =>
    ((await (await page.request.get(`/api/proxy${path}`)).json()).data as { id: string }[])[0]!.id;
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`/api/proxy${path}`, { data });
    expect(response.status()).toBe(201);
    return (await response.json()) as { id: string };
  };
  const server = await post("/servers", {
    name: SERVER,
    ipAddress: "192.0.2.20",
    environmentId: await first("/environments/options"),
    operatingSystemId: await first("/operating-systems/options"),
    cpuCount: 1,
    coresPerSocket: 1,
    infraType: "CLOUD",
  });
  return post("/databases", { name: DATABASE, serverId: server.id, dbmsId: await first("/dbms/options") });
}

test("notas: linha do tempo, edição, eliminação e sino", async ({ page }) => {
  const database = await createDatabase(page);
  // Os testes entram como o admin real, que pode estar a usar o sino: o estado "visto" é simulado
  // (só com as notas deste teste), para não limpar as notificações dele nem depender delas
  let seenUntil: string | undefined;
  await page.route("**/api/proxy/notifications/seen", async (route) => {
    seenUntil = (route.request().postDataJSON() as { until: string }).until;
    await route.fulfill({ status: 204 });
  });
  await page.route("**/api/proxy/notifications", async (route) => {
    const notes = (await (await page.request.get(`/api/proxy/databases/${database.id}/notes`)).json()).data as object[];
    const data = seenUntil ? [] : notes;
    await route.fulfill({ json: { data, total: data.length } });
  });

  await page.goto("/databases");
  await search(page, DATABASE);
  await page.locator("main tbody tr").filter({ hasText: DATABASE }).getByRole("button", { name: "Editar" }).click();
  await sheet(page).getByRole("tab", { name: "Notas" }).click();
  await expect(sheet(page).getByText("Ainda não há notas.")).toBeVisible();

  // ---- Adicionar: a mais recente em primeiro ----
  const add = sheet(page).getByRole("button", { name: "Adicionar nota" });
  await expect(add).toBeDisabled();
  const items = sheet(page).getByRole("list", { name: "Linha do tempo das notas" }).getByRole("listitem");
  for (const [index, text] of ["Migrado para o novo storage", "Backup validado\nSem erros"].entries()) {
    await sheet(page).getByLabel("Nova nota").fill(text);
    await add.click();
    await expect(items).toHaveCount(index + 1);
  }
  await expect(items.nth(0)).toContainText("Backup validado");
  await expect(items.nth(1)).toContainText("Migrado para o novo storage");
  // A mensagem "Registo guardado" tem pouco contraste enquanto aparece e desaparece
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await expectAccessible(page, "separador das notas");

  // ---- Editar e eliminar ----
  await items.nth(1).getByRole("button", { name: /^Editar nota/ }).click();
  await sheet(page).getByLabel("Texto da nota").fill("Migrado para o storage B");
  await items.nth(1).getByRole("button", { name: "Guardar" }).click();
  await expect(items.nth(1)).toContainText("Migrado para o storage B");
  await expect(items.nth(1)).toContainText("editada");
  await items.nth(1).getByRole("button", { name: /^Eliminar nota/ }).click();
  await page.getByRole("dialog", { name: "Eliminar nota" }).getByRole("button", { name: "Eliminar" }).click();
  await expect(items).toHaveCount(1);
  await sheet(page).getByRole("button", { name: "Fechar" }).last().click();
  await expect(sheet(page)).toBeHidden();

  // ---- Sino: antes do idioma, com contador; abrir mostra a nota e limpa o contador ----
  const bell = page.getByRole("button", { name: /^Notificações/ });
  const badge = page.locator('[data-slot="notification-count"]');
  await expect(badge).toBeVisible();
  const [bellBox, languageBox] = [await bell.boundingBox(), await page.getByRole("button", { name: "Idioma" }).boundingBox()];
  expect(bellBox!.x).toBeLessThan(languageBox!.x);
  await bell.click();
  const panel = page.locator('[data-slot="popover-content"]');
  const notification = panel.getByRole("link", { name: new RegExp(DATABASE) });
  await expect(notification).toContainText("Backup validado");
  await expect(badge).toBeHidden();
  expect(seenUntil).toBeTruthy();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await expectAccessible(page, "painel do sino");

  // A notificação abre o banco de dados no separador das notas
  await notification.click();
  await expect(sheet(page).getByRole("tab", { name: "Notas", selected: true })).toBeVisible();
  await expect(items).toHaveCount(1);
  await sheet(page).getByRole("button", { name: "Fechar" }).last().click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/databases$/);

  // ---- Nota de outro utilizador: sem botões para quem não a pode gerir ----
  await page.route(`**/api/proxy/databases/${database.id}/notes`, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: object[] };
    await route.fulfill({ response, json: { data: body.data.map((note) => ({ ...note, canManage: false })) } });
  });
  await page.goto(`/databases?database=${database.id}`);
  await expect(items).toHaveCount(1);
  await expect(items.getByRole("button")).toHaveCount(0);
});
