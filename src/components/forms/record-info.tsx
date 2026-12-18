"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { RecordMeta } from "@/components/data-table/common-columns";

/** Data e utilizador de cadastro (só de leitura), no fim dos formulários de edição. */
export function RecordInfo({ record }: { record: Pick<RecordMeta, "createdAt" | "createdBy"> }) {
  const t = useTranslations("common");
  const format = useFormatter();

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
      <dt className="text-muted-foreground">{t("createdAt")}</dt>
      <dd>{format.dateTime(new Date(record.createdAt), { dateStyle: "medium", timeStyle: "short" })}</dd>
      <dt className="text-muted-foreground">{t("createdBy")}</dt>
      <dd>{record.createdBy?.name ?? t("system")}</dd>
    </dl>
  );
}
