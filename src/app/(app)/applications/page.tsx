import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { ApplicationsTable } from "./applications-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("applications") };
}

export default function ApplicationsPage() {
  return (
    <ModulePage module="applications">
      <ApplicationsTable />
    </ModulePage>
  );
}
