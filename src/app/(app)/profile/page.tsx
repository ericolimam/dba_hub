import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { MyProfile } from "./my-profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.myProfile");
  return { title: t("title") };
}

/** "O meu perfil": disponível para todos os utilizadores, sem permissão de módulo. */
export default async function MyProfilePage() {
  const t = await getTranslations("pages.myProfile");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <PageBody>
        <MyProfile />
      </PageBody>
    </>
  );
}
