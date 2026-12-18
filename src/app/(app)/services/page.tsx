import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("services") };
}

export default function Page() {
  return <ModulePlaceholder page="services" module="services" sprint={4} />;
}
