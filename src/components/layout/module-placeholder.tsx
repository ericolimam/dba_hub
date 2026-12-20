import { getTranslations } from "next-intl/server";
import { ConstructionIcon, ShieldAlertIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/server/current-user";
import { can, type ModuleKey } from "@/lib/session-user";
import type { NavKey } from "./nav-config";
import { PageBody, PageHeader } from "./page-header";

type PageKey = Exclude<NavKey, "dashboard" | "catalog" | "registry" | "docs" | "architecture" | "api">;

/** Ecrã de acesso negado, para páginas de módulos sem permissão de "ver". */
export async function Forbidden() {
  const t = await getTranslations("pages.forbidden");
  return (
    <PageBody>
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-card px-4 py-16 text-center">
        <ShieldAlertIcon className="size-8 text-destructive" />
        <p className="font-medium">{t("title")}</p>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
    </PageBody>
  );
}

/**
 * Página provisória de um módulo de uma sprint futura (mantém o menu navegável).
 * Verifica já a permissão de "ver" do módulo, como as páginas finais farão.
 */
export async function ModulePlaceholder({ page, module, sprint }: { page: PageKey; module: ModuleKey; sprint: number }) {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, module)) return <Forbidden />;

  return (
    <>
      <PageHeader title={t(`nav.${page}`)} subtitle={t(`pages.${page}.subtitle`)} />
      <PageBody>
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-card px-4 py-16 text-center">
          <ConstructionIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">{t("pages.comingSoon.title")}</p>
          <p className="text-sm text-muted-foreground">{t("pages.comingSoon.description", { sprint })}</p>
        </div>
      </PageBody>
    </>
  );
}
