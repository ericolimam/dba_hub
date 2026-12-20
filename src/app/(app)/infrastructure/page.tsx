import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePage } from "@/components/layout/module-page";
import { InfrastructureView } from "./infrastructure-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("infrastructure") };
}

export default function InfrastructurePage() {
  return (
    <ModulePage module="infrastructure">
      <InfrastructureView />
    </ModulePage>
  );
}
