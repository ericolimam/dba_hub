import { getTranslations } from "next-intl/server";
import { CircleAlertIcon } from "lucide-react";

/** O backend não respondeu: a documentação é gerada por ele. */
export async function DocsUnavailable() {
  const t = await getTranslations("docs");
  return (
    <div role="alert" className="text-muted-foreground flex items-center gap-2 rounded-lg border p-4 text-sm">
      <CircleAlertIcon aria-hidden className="size-4 shrink-0" />
      {t("unavailable")}
    </div>
  );
}
