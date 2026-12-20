import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { DatabasesTable } from "./databases-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("databases") };
}

export default function DatabasesPage() {
  return (
    <ModulePage module="databases">
      <DatabasesTable />
    </ModulePage>
  );
}
