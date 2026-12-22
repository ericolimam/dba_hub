import { expect, test } from "@playwright/test";
import { expectAccessible, sheet } from "./helpers";

test("painel de filtros: opções, contagem, ordenação e limpar", async ({ page }) => {
  const totalOf = async (query: string) =>
    (await (await page.request.get(`/api/proxy/databases?limit=1${query}`)).json()).total as number;
  const environments = (await (await page.request.get("/api/proxy/environments/options")).json()).data as {
    id: string;
    name: string;
  }[];
  const environment = environments.find((item) => item.name === "Produção")!;

  await page.goto("/databases");
  const trigger = page.getByRole("button", { name: /^Filtrar/ });
  await trigger.click();
  const panel = sheet(page);
  await expect(panel.getByRole("heading", { name: "Filtrar" })).toBeVisible();
  const row = (name: string) => panel.getByRole("button", { name: new RegExp(`^${name}`) });
  await expect(row("Ordenar por")).toContainText("Banco de dados · Crescente");
  await expect(row("Ambiente")).toContainText("Todos");
  await expect(panel.getByRole("button", { name: "Limpar" })).toHaveCount(0);
  await expectAccessible(page, "painel de filtros");

  // Escolher uma opção volta à lista de filtros, aplica-se logo e atualiza a contagem
  await row("Ambiente").click();
  await expect(panel.getByRole("heading", { name: "Ambiente" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Todos" })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Produção", exact: true }).click();
  await expect(row("Ambiente")).toContainText("Produção");
  await expect(row("Ambiente")).toBeFocused();
  const filtered = await totalOf(`&environmentId=${environment.id}`);
  await expect(panel.getByRole("button", { name: /^Ver \d+ registos?$/ })).toHaveText(new RegExp(`^Ver ${filtered} registos?$`));

  // Muitas opções: pesquisa dentro do filtro
  await row("Servidor").click();
  await panel.getByRole("textbox", { name: "Pesquisar..." }).fill("não existe nenhum");
  await expect(panel.getByText("Nenhuma opção encontrada.")).toBeVisible();
  await expectAccessible(page, "opções de um filtro");
  await panel.getByRole("button", { name: "Voltar aos filtros" }).click();

  // Ordenação
  await row("Ordenar por").click();
  await panel.getByRole("button", { name: "Decrescente" }).click();
  await panel.getByRole("button", { name: "Servidor", exact: true }).click();
  await expect(row("Ordenar por")).toContainText("Servidor · Decrescente");

  // O botão do fundo fecha o painel e a lista fica filtrada e ordenada
  await panel.getByRole("button", { name: /^Ver \d+ registos?$/ }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toContainText("1");
  await expect(page.getByText(`de ${filtered}`, { exact: false }).first()).toBeVisible();
  const sorted = await page.request.get(
    `/api/proxy/databases?limit=1&environmentId=${environment.id}&sort=server&order=desc`,
  );
  const first = (await sorted.json()).data[0] as { server: { name: string } };
  await expect(page.locator("main tbody tr").first()).toContainText(first.server.name);

  // Limpar repõe filtros e ordenação
  await trigger.click();
  await panel.getByRole("button", { name: "Limpar" }).click();
  await expect(row("Ambiente")).toContainText("Todos");
  await expect(row("Ordenar por")).toContainText("Banco de dados · Crescente");
  await panel.getByRole("button", { name: "Fechar" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toHaveText("Filtrar");
});

// O painel é o mesmo em todas as listas: confirma que abre com os filtros de cada uma
test("todas as listas abrem o painel de filtros", async ({ page }) => {
  for (const [path, filter] of [
    ["/servers", "Ambiente"],
    ["/environments", "Estado"],
    ["/operating-systems", "Fornecedor"],
    ["/dbms", "Fornecedor"],
    ["/vendors", "Estado"],
    ["/services", "Estado"],
    ["/admin/users", "Estado"],
    ["/admin/profiles", "Estado"],
    ["/admin/audit", "Período"],
  ] as const) {
    await page.goto(path);
    await page.getByRole("button", { name: /^Filtrar/ }).click();
    await expect(sheet(page).getByRole("button", { name: /^Ordenar por/ }), path).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: new RegExp(`^${filter}`) }), path).toBeVisible();
  }
});
