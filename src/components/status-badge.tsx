import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

export function StatusBadge({ active }: { active: boolean }) {
  const t = useTranslations("common");
  return (
    <Badge
      variant="outline"
      className={
        active
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "text-muted-foreground"
      }
    >
      {active ? t("active") : t("inactive")}
    </Badge>
  );
}
