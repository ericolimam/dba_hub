import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

/** Indicador do dashboard: rótulo, valor e uma linha de contexto. Leva à lista respetiva. */
export function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  href,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  href?: string;
}) {
  const body = (
    <Card size="sm" className="h-full gap-1 px-4 transition-colors group-hover/tile:bg-muted/50">
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex size-7 items-center justify-center rounded-md bg-brand text-brand-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        {label}
      </span>
      <span className="font-heading text-3xl font-semibold tracking-tight">{value}</span>
      {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
    </Card>
  );
  return href ? (
    <Link href={href} className="group/tile rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {body}
    </Link>
  ) : (
    body
  );
}
