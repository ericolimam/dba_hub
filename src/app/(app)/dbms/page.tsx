import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { DbmsTable } from "./dbms-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("dbms") };
}

export default function DbmssPage() {
  return (
    <ModulePage module="dbms">
      <DbmsTable />
    </ModulePage>
  );
}
