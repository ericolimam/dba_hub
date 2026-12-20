import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/current-user";
import { can } from "@/lib/session-user";
import { UsersTable } from "./users-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("users") };
}

export default async function UsersPage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  if (!can(user, "users")) return <Forbidden />;

  return (
    <>
      <PageHeader title={t("nav.users")} subtitle={t("pages.users.subtitle")} />
      <PageBody>
        <UsersTable />
      </PageBody>
    </>
  );
}
