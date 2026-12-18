import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Forbidden } from "@/components/layout/module-placeholder";
import { visibleAdminLinks } from "@/components/layout/nav-config";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/server/current-user";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("admin") };
}

/** Atalhos para os módulos administrativos a que o utilizador tem acesso. */
export default async function AdminPage() {
  const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
  const links = visibleAdminLinks(user.permissions);
  if (links.length === 0) return <Forbidden />;

  return (
    <>
      <PageHeader title={t("nav.admin")} subtitle={t("pages.admin.subtitle")} />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {links.map((link) => (
            <Link key={link.key} href={link.href} className="rounded-xl transition-shadow hover:shadow-md">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <link.icon className="size-4 text-primary" />
                    {t(`nav.${link.key}`)}
                  </CardTitle>
                  <CardDescription>{t(`pages.${link.key as "users" | "profiles" | "audit"}.subtitle`)}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </PageBody>
    </>
  );
}
