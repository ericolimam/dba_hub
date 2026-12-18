import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("databases") };
}

export default function Page() {
  return <ModulePlaceholder page="databases" module="databases" sprint={5} />;
}
