import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { backendGet } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/current-user";
import frontendPackage from "../../../../../package.json";
import { DocsUnavailable } from "../docs-unavailable";
import type { ArchitectureFacts } from "../types";
import { buildArchitectureDocument, type Translate } from "./architecture-doc";
import { ArchitectureView } from "./architecture-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("architecture") };
}

/** Documentação da arquitetura: gerada a partir do código (package.json, Prisma, módulos) e das traduções. */
export default async function ArchitecturePage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  const facts = await backendGet<ArchitectureFacts>("/docs/architecture", user.id);
  const translate: Translate = Object.assign(
    (key: string, values?: Record<string, string | number>) => t(key as never, values as never),
    { has: (key: string) => t.has(key as never) },
  );

  return (
    <>
      <PageHeader title={t("docs.architecture.title")} subtitle={t("docs.architecture.subtitle")} />
      <PageBody>
        {facts ? (
          <ArchitectureView document={buildArchitectureDocument(translate, facts, frontendPackage)} />
        ) : (
          <DocsUnavailable />
        )}
      </PageBody>
    </>
  );
}
