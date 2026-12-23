import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers";

// Todos os ecrãs, nos dois temas: sem violações graves/críticas de WCAG 2.1 AA
const PAGES = [
  ["/", "Dashboard"],
  ["/databases", "Bancos de dados"],
  ["/servers", "Servidores"],
  ["/infrastructure", "Infraestrutura"],
  ["/environments", "Ambientes"],
  ["/operating-systems", "Sistemas operacionais"],
  ["/dbms", "SGBD"],
  ["/vendors", "Fornecedores"],
  ["/services", "Serviços"],
  ["/applications", "Aplicações"],
  ["/admin/users", "Utilizadores"],
  ["/admin/profiles", "Perfis de acesso"],
  ["/admin/audit", "Auditoria"],
  ["/profile", "O meu perfil"],
  ["/docs/architecture", "Arquitetura do DBA Hub"],
  ["/docs/api", "Documentação da API"],
] as const;

for (const scheme of ["light", "dark"] as const) {
  test.describe(`acessibilidade (tema ${scheme === "light" ? "claro" : "escuro"})`, () => {
    test.use({ colorScheme: scheme });

    for (const [path, title] of PAGES) {
      test(`${title} (${path})`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
        await page.waitForLoadState("networkidle");
        await expectAccessible(page, `${path} (${scheme})`);
      });
    }

    test("diagrama de infraestrutura com dados", async ({ page }) => {
      // Primeiro serviço que tenha servidores (os dados são os da base de dados em uso)
      const services = (await (await page.request.get("/api/proxy/services/options")).json()).data as { id: string }[];
      let serviceId: string | undefined;
      for (const service of services) {
        const map = await (await page.request.get(`/api/proxy/infrastructure?serviceId=${service.id}`)).json();
        if (map.totals?.servers > 0) {
          serviceId = service.id;
          break;
        }
      }
      test.skip(!serviceId, "Nenhum serviço com servidores");
      await page.goto(`/infrastructure?service=${serviceId}`);
      await expect(page.getByRole("figure")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectAccessible(page, `diagrama de infraestrutura (${scheme})`);
    });

    test("formulário de banco de dados aberto", async ({ page }) => {
      await page.goto("/databases");
      await page.getByRole("button", { name: "Novo banco de dados" }).click();
      await expect(page.locator("#database-name")).toBeFocused();
      await page.waitForTimeout(500); // animação do painel
      await expectAccessible(page, `formulário de banco de dados (${scheme})`);
    });
  });
}
