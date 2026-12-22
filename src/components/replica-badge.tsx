"use client";

import { useTranslations } from "next-intl";
import { CopyIcon } from "lucide-react";

/** Etiqueta "Réplica" (ícone + texto) dos bancos de dados que são réplicas. */
export function ReplicaBadge() {
  const t = useTranslations("pages.databases");
  return (
    <span className="bg-muted inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap">
      <CopyIcon aria-hidden className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
      {t("replica")}
    </span>
  );
}
