import { expect, test, type Page } from "@playwright/test";

// Colunas das listas (componente comum DataTable): escolha e larguras guardadas por utilizador no backend
const KEY = "table:/environments";
let original: unknown = null;

const preferences = async (page: Page) =>
  ((await (await page.request.get("/api/proxy/preferences")).json()).data as Record<string, unknown>)[KEY] ?? null;
const savePreference = (page: Page, value: unknown) =>
  page.request.put("/api/proxy/preferences", { data: { key: KEY, value } });

const headerWidth = async (page: Page, name: string) =>
  (await page.getByRole("columnheader", { name }).boundingBox())!.width;

async function openEnvironments(page: Page) {
  await page.goto("/environments");
  await expect(page.getByRole("heading", { level: 1, name: "Ambientes" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test.beforeEach(async ({ page }) => {
  // O utilizador dos testes é o admin real: guarda as preferências dele e começa sem nenhuma
  original = await preferences(page);
  await savePreference(page, null);
});

test.afterEach(async ({ page }) => {
  await savePreference(page, original);
});

test("colunas escolhidas ficam guardadas para o utilizador", async ({ page, browser }) => {
  await openEnvironments(page);
  const colorHeader = page.getByRole("columnheader", { name: /^Cor/ });
  await expect(colorHeader).toBeVisible();

  await page.getByRole("button", { name: "Escolher colunas" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Cor" }).click();
  await page.keyboard.press("Escape");
  await expect(colorHeader).toBeHidden();
  await expect.poll(() => preferences(page)).toMatchObject({ hidden: ["color"] });

  // Nova sessão do mesmo utilizador (outro browser, sem cache): a coluna continua oculta
  const other = await browser.newContext({ storageState: "e2e/.auth/admin.json" });
  const otherPage = await other.newPage();
  await openEnvironments(otherPage);
  await expect(otherPage.getByRole("columnheader", { name: /^Ordenar por Ambiente/ })).toBeVisible();
  await expect(otherPage.getByRole("columnheader", { name: /^Cor/ })).toHaveCount(0);
  await other.close();

  // Voltar a mostrar
  await page.getByRole("button", { name: "Escolher colunas" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Cor" }).click();
  await page.keyboard.press("Escape");
  await expect(colorHeader).toBeVisible();
  await expect.poll(() => preferences(page)).toBeNull();
});

test("redimensionar colunas: rato, teclado, persistência e repor", async ({ page }) => {
  await openEnvironments(page);

  const handle = page.getByRole("separator", { name: "Redimensionar a coluna Ambiente" });
  const before = await headerWidth(page, "Ordenar por Ambiente");
  const box = (await handle.boundingBox())!;

  // Arrastar 120 px para a direita
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const dragged = await headerWidth(page, "Ordenar por Ambiente");
  expect(dragged).toBeGreaterThan(before + 100);
  expect(dragged).toBeLessThan(before + 140);

  // Gravado no backend e mantém-se depois de recarregar
  await expect.poll(async () => ((await preferences(page)) as { widths?: Record<string, number> } | null)?.widths?.name).toBeCloseTo(dragged, -1);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect.poll(() => headerWidth(page, "Ordenar por Ambiente")).toBeCloseTo(dragged, -1);

  // Teclado: seta esquerda reduz 16 px
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => headerWidth(page, "Ordenar por Ambiente")).toBeCloseTo(dragged - 16, -1);

  // Repor larguras no menu de colunas
  await page.getByRole("button", { name: "Escolher colunas" }).click();
  await page.getByRole("menuitem", { name: "Repor larguras das colunas" }).click();
  await expect.poll(() => headerWidth(page, "Ordenar por Ambiente")).toBeCloseTo(before, -1);
  await expect.poll(() => preferences(page)).toBeNull();
});
