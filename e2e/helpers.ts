import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const ADMIN_EMAIL = "admin@dbahub.local";

/** Password do admin: E2E_ADMIN_PASSWORD ou SEED_ADMIN_PASSWORD de backend/.env (nunca no código). */
export function adminPassword(): string {
  if (process.env.E2E_ADMIN_PASSWORD) return process.env.E2E_ADMIN_PASSWORD;
  const env = readFileSync("backend/.env", "utf8");
  const match = env.match(/^SEED_ADMIN_PASSWORD=(.*)$/m);
  if (!match) throw new Error("Defina E2E_ADMIN_PASSWORD ou SEED_ADMIN_PASSWORD em backend/.env");
  return match[1]!.trim().replace(/^"|"$/g, "");
}

/**
 * Os testes estão escritos em português: precisam de um servidor com os três idiomas ativos
 * (APP_LOCALES=pt,en,es; por omissão a aplicação só tem inglês) e do cookie do idioma em "pt".
 */
export const PT_LOCALE_COOKIE = {
  name: "NEXT_LOCALE",
  value: "pt",
  domain: new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname,
  path: "/",
  expires: -1,
  httpOnly: false,
  secure: false,
  sameSite: "Lax" as const,
};

export async function login(page: Page, email = ADMIN_EMAIL, password = adminPassword()) {
  await page.context().addCookies([PT_LOCALE_COOKIE]);
  await page.goto("/login");
  const lang = await page.locator("html").getAttribute("lang");
  if (lang !== "pt") {
    throw new Error(`A aplicação está em "${lang}". Os testes E2E precisam do português: arranque o servidor com APP_LOCALES=pt,en,es.`);
  }
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Nome único para os registos de um teste (apagados no fim). */
export const uniqueName = (prefix: string) => `E2E ${prefix} ${Date.now()}`;

export const sheet = (page: Page) => page.locator('[data-slot="sheet-content"]');

/** Escolhe uma opção num select (Base UI). */
export async function pick(page: Page, trigger: string, option: string | RegExp) {
  await page.locator(trigger).click();
  await page.getByRole("option", { name: option }).first().click();
}

export async function search(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Pesquisar..." }).fill(text);
}

/** Pesquisa e espera que a lista tenha exatamente as linhas indicadas. */
export async function expectRows(page: Page, text: string, count: number) {
  await search(page, text);
  await expect(page.locator("main tbody tr").filter({ hasText: text })).toHaveCount(count);
  // A linha já podia estar visível antes da pesquisa: espera que as restantes desapareçam
  if (count > 0) await expect(page.locator("main tbody tr")).toHaveCount(count);
}

/** Apaga pela lista todos os registos cuja primeira coluna contém o texto. */
export async function purge(page: Page, path: string, text: string) {
  await page.goto(path);
  await search(page, text);
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 20; i++) {
    const row = page.locator("main tbody tr").filter({ hasText: text }).first();
    if (!(await row.isVisible().catch(() => false))) return;
    await row.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.waitForLoadState("networkidle");
  }
}

/** Verificação de acessibilidade (WCAG 2.1 AA): falha com as violações graves ou críticas. */
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.help} -> ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(serious, `Acessibilidade em ${label}`).toEqual([]);
}

/**
 * Os testes entram como o admin real, que pode ter ocultado colunas: tira as preferências das listas
 * indicadas e devolve uma função que repõe as do utilizador.
 */
export async function withDefaultColumns(page: Page, resources: string[]) {
  const keys = resources.map((resource) => `table:${resource}`);
  const all = (await (await page.request.get("/api/proxy/preferences")).json()).data as Record<string, unknown>;
  const saved = keys.map((key) => [key, all[key] ?? null] as const);
  for (const key of keys) await page.request.put("/api/proxy/preferences", { data: { key, value: null } });
  return async (restorePage: Page = page) => {
    for (const [key, value] of saved) await restorePage.request.put("/api/proxy/preferences", { data: { key, value } });
  };
}
