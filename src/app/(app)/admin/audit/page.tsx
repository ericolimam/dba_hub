import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/current-user";
import { can } from "@/lib/session-user";
import { AuditTable } from "./audit-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("audit") };
}

export default async function AuditPage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, "audit")) return <Forbidden />;

  return (
    <>
      <PageHeader title={t("nav.audit")} subtitle={t("pages.audit.subtitle")} />
      <PageBody>
        <AuditTable />
      </PageBody>
    </>
  );
}
