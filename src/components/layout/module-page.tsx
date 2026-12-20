import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/current-user";
import { can, type ModuleKey } from "@/lib/session-user";
import type { NavKey } from "./nav-config";

type PageKey = Extract<ModuleKey, NavKey>;

/** Página de um módulo: verifica a permissão de ver e mostra o cabeçalho (título do menu + subtítulo). */
export async function ModulePage({ module, children }: { module: PageKey; children: React.ReactNode }) {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, module)) return <Forbidden />;

  return (
    <>
      <PageHeader title={t(`nav.${module}`)} subtitle={t(`pages.${module}.subtitle`)} />
      <PageBody>{children}</PageBody>
    </>
  );
}
