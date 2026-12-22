"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api } from "@/lib/api-client";
import type { DatabaseNote } from "@/lib/database-note";
import { can } from "@/lib/session-user";
import { useCurrentUser } from "./current-user-context";

type Inbox = { data: Omit<DatabaseNote, "canManage">[]; total: number };

const QUERY_KEY = ["/notifications"];
const REFRESH_MS = 30_000;

/** Sino da barra superior: notas novas dos bancos de dados. Só para quem pode ver bancos de dados. */
export function NotificationsBell() {
  const user = useCurrentUser();
  return can(user, "databases") ? <Bell /> : null;
}

function Bell() {
  const t = useTranslations("notifications");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const inbox = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.get<Inbox>("/notifications"),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  // As notas mostradas ficam no painel até o fechar, mesmo depois de o contador ser limpo
  const [shown, setShown] = useState<Inbox | null>(null);
  const [error, setError] = useState<unknown>(null);

  const markSeen = useMutation({
    mutationFn: (until: string) => api.post("/notifications/seen", { until }),
    onSuccess: async () => {
      // Cancela um pedido em curso, que ainda traria as notas já vistas
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      queryClient.setQueryData<Inbox>(QUERY_KEY, { data: [], total: 0 });
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const onOpenChange = async (next: boolean) => {
    openRef.current = next;
    setOpen(next);
    if (!next) return;
    setShown(null);
    setError(null);
    const result = await inbox.refetch();
    // Fechado antes de as notas aparecerem: continuam por ver
    if (!openRef.current) return;
    if (result.isError || !result.data) {
      setError(result.error);
      return;
    }
    setShown(result.data);
    const newest = result.data.data[0];
    if (newest) markSeen.mutate(newest.createdAt);
  };

  const total = inbox.data?.total ?? 0;
  const hidden = shown ? shown.total - shown.data.length : 0;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={<Button variant="ghost" size="icon-sm" className="relative" aria-label={t("label", { count: total })} />}
      >
        <BellIcon />
        {total > 0 && (
          <span
            aria-hidden
            data-slot="notification-count"
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-semibold text-white tabular-nums"
          >
            {total > 99 ? "99+" : total}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent>
        <PopoverTitle className="border-b px-3 py-2">{t("title")}</PopoverTitle>
        {error ? (
          <p role="alert" className="p-4 text-destructive">
            {errorMessage(error)}
          </p>
        ) : !shown ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : shown.data.length === 0 ? (
          <p className="p-4 text-center text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {shown.data.map((note) => (
              <li key={note.id}>
                <Link
                  href={`/databases?database=${note.databaseId}`}
                  onClick={() => void onOpenChange(false)}
                  className="flex gap-2.5 px-3 py-2.5 outline-none hover:bg-muted focus-visible:bg-muted"
                >
                  <UserAvatar user={note.createdBy ?? { name: tCommon("system"), photoId: null }} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{note.database.name}</span>
                    <span className="line-clamp-3 break-words whitespace-pre-line">{note.content}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {note.createdBy?.name ?? tCommon("system")} ·{" "}
                      <time dateTime={note.createdAt}>
                        {format.dateTime(new Date(note.createdAt), { dateStyle: "short", timeStyle: "short" })}
                      </time>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {hidden > 0 && <p className="border-t px-3 py-2 text-xs text-muted-foreground">{t("more", { count: hidden })}</p>}
      </PopoverContent>
    </Popover>
  );
}
