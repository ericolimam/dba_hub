import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { EnvironmentsTable } from "./environments-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("environments") };
}

export default function EnvironmentsPage() {
  return (
    <ModulePage module="environments">
      <EnvironmentsTable />
    </ModulePage>
  );
}
