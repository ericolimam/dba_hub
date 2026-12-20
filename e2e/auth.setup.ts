import { test as setup } from "@playwright/test";
import { login } from "./helpers";

// Inicia sessão uma vez e guarda os cookies para os restantes testes
setup("sessão do administrador", async ({ page }) => {
  await login(page);
  await page.context().storageState({ path: "e2e/.auth/admin.json" });
});
