import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/current-user";
import { can } from "@/lib/session-user";
import { VendorsTable } from "./vendors-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("vendors") };
}

export default async function VendorsPage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, "vendors")) return <Forbidden />;

  return (
    <>
      <PageHeader title={t("nav.vendors")} subtitle={t("pages.vendors.subtitle")} />
      <PageBody>
        <VendorsTable />
      </PageBody>
    </>
  );
}
