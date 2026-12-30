import { defineConfig } from "@playwright/test";

/**
 * Testes E2E com o Edge instalado no Windows (não é preciso descarregar browsers).
 * Usam a base de dados local: correm em série e cada teste apaga o que cria (prefixo "E2E").
 * A password do admin vem de E2E_ADMIN_PASSWORD ou, por omissão, de SEED_ADMIN_PASSWORD em backend/.env.
 * Os testes estão em português: o servidor tem de ter os três idiomas ativos (APP_LOCALES=pt,en,es),
 * porque por omissão a aplicação só tem inglês. Se o servidor já estiver a correr sem eles, o login avisa.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.E2E_CHANNEL ?? "msedge",
    locale: "pt-PT",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "e2e",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/admin.json" },
      testIgnore: /auth\.setup\.ts/,
    },
  ],
  // Reaproveita os servidores de desenvolvimento se já estiverem a correr
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    env: { APP_LOCALES: "pt,en,es" },
    timeout: 120_000,
  },
});
