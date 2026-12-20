"use client";

import { useTranslations } from "next-intl";
import { DatabaseBackupIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Etiqueta "Backup" (ícone + texto) dos bancos de dados de backup: na lista e no diagrama de infraestrutura. */
export function BackupBadge({ className, ...props }: { className?: string; "aria-hidden"?: boolean }) {
  const t = useTranslations("pages.databases");
  return (
    <span
      {...props}
      className={cn(
        "bg-muted inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <DatabaseBackupIcon aria-hidden className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      {t("backup")}
    </span>
  );
}
