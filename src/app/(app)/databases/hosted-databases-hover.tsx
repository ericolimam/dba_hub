"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { DatabaseIcon } from "lucide-react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { Database } from "./database-form";

interface HostedDatabase {
  id: string;
  name: string;
  notes: string | null;
}

/**
 * Ícone com o número de bases de dados de um banco de dados (instância). Ao passar o rato
 * (ou ao focar com o teclado) mostra a lista; só a pede ao backend quando abre.
 */
export function HostedDatabasesHover({ database }: { database: Database }) {
  const t = useTranslations("pages.databases.hosted");
  const [open, setOpen] = useState(false);
  const count = database.hostedDatabaseCount;
  // Mesma chave do separador "Bases de dados": partilha a cache e atualiza-se com as alterações
  const entries = useQuery({
    queryKey: ["/databases", database.id, "hosted-databases"],
    queryFn: () => api.get<{ data: HostedDatabase[] }>(`/databases/${database.id}/hosted-databases`),
    select: (result) => result.data,
    enabled: open && count > 0,
  });

  return (
    <HoverCard open={open} onOpenChange={setOpen}>
      <HoverCardTrigger
        render={<button type="button" />}
        aria-label={t("popupLabel", { count, name: database.name })}
        // Não abre o registo quando se clica no ícone
        onClick={(event) => event.stopPropagation()}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          count === 0 && "text-muted-foreground",
        )}
      >
        <DatabaseIcon className={cn("size-4", count > 0 && "text-amber-500 dark:text-brand")} />
        {count}
      </HoverCardTrigger>
      <HoverCardContent>
        <div className="mb-2 border-b pb-2">
          <p className="font-medium">{t("popupTitle")}</p>
          <p className="text-xs text-muted-foreground">
            {database.name} · {database.server.name}
            <span className="font-mono"> ({database.server.ipAddress})</span>
          </p>
        </div>
        {count === 0 ? (
          <p className="py-2 text-center text-xs text-muted-foreground">{t("popupEmpty")}</p>
        ) : entries.isLoading ? (
          <div className="space-y-1.5">
            {Array.from({ length: Math.min(count, 4) }, (_, index) => (
              <Skeleton key={index} className="h-5 w-full" />
            ))}
          </div>
        ) : (
          <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {entries.data?.map((entry) => (
              <li key={entry.id} className="flex items-start gap-2">
                <DatabaseIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate">{entry.name}</span>
                  {entry.notes && <span className="block truncate text-xs text-muted-foreground">{entry.notes}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {count > 0 && (
          <p className="mt-2 border-t pt-2 text-right text-xs text-muted-foreground">{t("total", { count })}</p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
