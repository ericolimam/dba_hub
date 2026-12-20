import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { OperatingSystemsTable } from "./operating-systems-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("operatingSystems") };
}

export default function OperatingSystemsPage() {
  return (
    <ModulePage module="operatingSystems">
      <OperatingSystemsTable />
    </ModulePage>
  );
}
