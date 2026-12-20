import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/current-user";
import { can } from "@/lib/session-user";
import { ProfilesTable } from "./profiles-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("profiles") };
}

export default async function ProfilesPage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, "profiles")) return <Forbidden />;

  return (
    <>
      <PageHeader title={t("nav.profiles")} subtitle={t("pages.profiles.subtitle")} />
      <PageBody>
        <ProfilesTable />
      </PageBody>
    </>
  );
}
