import { expect, test } from "@playwright/test";

const LANGUAGES = [
  { code: "en", nav: ["Databases", "Servers", "Environments"], heading: "Dashboard", login: "Sign in" },
  { code: "es", nav: ["Bases de datos", "Servidores", "Entornos"], heading: "Panel", login: "Iniciar sesión" },
  { code: "pt", nav: ["Bancos de dados", "Servidores", "Ambientes"], heading: "Dashboard", login: "Iniciar sessão" },
] as const;

test("muda de idioma (EN, ES, PT) sem chaves por traduzir", async ({ page, context }) => {
  const missing: string[] = [];
  page.on("console", (message) => {
    if (/MISSING_MESSAGE|missing message/i.test(message.text())) missing.push(message.text());
  });

  for (const language of LANGUAGES) {
    await context.addCookies([{ name: "NEXT_LOCALE", value: language.code, url: "http://localhost:3000" }]);
    for (const path of ["/", "/databases", "/servers", "/admin/audit"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const nav = page.getByRole("navigation").first().or(page.locator('[data-sidebar="content"]'));
      for (const label of language.nav) await expect(nav.getByText(label, { exact: true }).first()).toBeVisible();
      // Nenhuma chave por traduzir visível (ex.: "pages.databases.name")
      await expect(page.locator("body")).not.toContainText(/\b(pages|common|errors|nav)\.[a-z]+\.[a-zA-Z]+/);
    }
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
  }
  expect(missing).toEqual([]);
});
