import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { backendGet } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/current-user";
import { DocsUnavailable } from "../docs-unavailable";
import type { OpenApiDocument } from "../types";
import { ApiView } from "./api-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("api") };
}

/** Documentação da API: gerada pelo backend a partir das próprias rotas (OpenAPI 3.1). */
export default async function ApiDocsPage() {
  const [t, user] = await Promise.all([getTranslations("apiDocs"), getCurrentUser()]);
  const spec = await backendGet<OpenApiDocument>("/docs/openapi", user.id);

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <PageBody>{spec ? <ApiView document={spec} /> : <DocsUnavailable />}</PageBody>
    </>
  );
}
