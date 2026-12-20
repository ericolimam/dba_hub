import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { ServicesTable } from "./services-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("services") };
}

export default function ServicesPage() {
  return (
    <ModulePage module="services">
      <ServicesTable />
    </ModulePage>
  );
}
