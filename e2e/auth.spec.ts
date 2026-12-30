import { expect, test } from "@playwright/test";
import { adminPassword, expectAccessible, PT_LOCALE_COOKIE } from "./helpers";

test.describe("autenticação", () => {
  // Sem sessão, mas com o idioma em português (os testes estão escritos em português)
  test.use({ storageState: { cookies: [PT_LOCALE_COOKIE], origins: [] } });

  test("sem sessão, as páginas redirecionam para o login (com regresso à página pedida)", async ({ page }) => {
    await page.goto("/databases");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdatabases/);
    await page.locator("#email").fill("admin@dbahub.local");
    await page.locator("#password").fill(adminPassword());
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/databases$/);
  });

  test("credenciais erradas mostram o erro e não entram", async ({ page }) => {
    await page.goto("/login");
    await page.locator("#email").fill("admin@dbahub.local");
    await page.locator("#password").fill("password-errada");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("E-mail ou palavra-passe incorretos.");
    await expect(page).toHaveURL(/\/login/);
  });

  test("página de login acessível, com o logótipo da TML", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("img", { name: "Transportes Metropolitanos de Lisboa" }).first()).toBeVisible();
    await expectAccessible(page, "login");
  });

  // Usa a sessão guardada (cada login conta para o limite de 10 tentativas em 15 minutos)
  test("terminar sessão volta ao login", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "e2e/.auth/admin.json" });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByRole("button", { name: /Administrador/ }).last().click();
    await page.getByRole("menuitem", { name: /Terminar sessão/ }).click();
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });
});
