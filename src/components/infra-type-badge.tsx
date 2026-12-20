import { useTranslations } from "next-intl";
import { CloudIcon, ServerIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const INFRA_TYPES = ["CLOUD", "ON_PREM"] as const;
export type InfraType = (typeof INFRA_TYPES)[number];

/** Cloud ou On-premises, com ícone. */
export function InfraTypeBadge({ type }: { type: InfraType }) {
  const t = useTranslations("pages.servers.infra");
  return (
    <Badge variant="outline" className="gap-1 font-normal">
      {/* Cor só no ícone; o texto mantém a cor normal para o contraste */}
      {type === "CLOUD" ? (
        <CloudIcon aria-hidden className="text-sky-600 dark:text-sky-400" />
      ) : (
        <ServerIcon aria-hidden className="text-violet-600 dark:text-violet-400" />
      )}
      {t(type)}
    </Badge>
  );
}
