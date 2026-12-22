"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/data-table/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/user-avatar";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api } from "@/lib/api-client";
import { NOTE_MAX_LENGTH, type DatabaseNote } from "@/lib/database-note";

/**
 * Separador "Notas": linha do tempo vertical, da nota mais recente para a mais antiga.
 * Quem vê o banco de dados pode adicionar notas, mesmo sem o poder editar.
 */
export function DatabaseNotesTab({ databaseId }: { databaseId: string }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const url = `/databases/${databaseId}/notes`;
  const notes = useQuery({
    queryKey: ["/databases", databaseId, "notes"],
    queryFn: () => api.get<{ data: DatabaseNote[] }>(url),
    select: (result) => result.data,
    // Podem existir notas novas de outros utilizadores
    refetchOnMount: "always",
  });
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<DatabaseNote | null>(null);

  const add = useNoteMutation((content: string) => api.post(url, { content }), t("common.saved"), () => setDraft(""));
  const update = useNoteMutation(
    ({ id, content }: { id: string; content: string }) => api.patch(`${url}/${id}`, { content }),
    t("common.saved"),
    () => setEditingId(null),
  );
  const remove = useNoteMutation((id: string) => api.delete(`${url}/${id}`), t("common.deleted"), () => setToDelete(null));

  return (
    <section className="space-y-5">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) add.mutate(draft.trim());
        }}
      >
        <Textarea
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={NOTE_MAX_LENGTH}
          aria-label={t("pages.databases.notes.new")}
          placeholder={t("pages.databases.notes.placeholder")}
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!draft.trim() || add.isPending}>
            {t("pages.databases.notes.add")}
          </Button>
        </div>
      </form>

      {notes.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : notes.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(notes.error)}
        </p>
      ) : notes.data?.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("pages.databases.notes.empty")}</p>
      ) : (
        <ol aria-label={t("pages.databases.notes.timeline")}>
          {notes.data?.map((note) => (
            <TimelineItem
              key={note.id}
              note={note}
              editing={editingId === note.id}
              pending={update.isPending}
              onEdit={() => setEditingId(note.id)}
              onCancel={() => setEditingId(null)}
              onSave={(content) => update.mutate({ id: note.id, content })}
              onDelete={() => setToDelete(note)}
            />
          ))}
        </ol>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("pages.databases.notes.deleteTitle")}
        description={t("pages.databases.notes.deleteDescription", { name: toDelete?.createdBy?.name ?? t("common.system") })}
        confirmLabel={t("common.delete")}
        pending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
      />
    </section>
  );
}

function useNoteMutation<TInput>(request: (input: TInput) => Promise<unknown>, message: string, onDone: () => void) {
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: async () => {
      toast.success(message);
      onDone();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/databases"], predicate: ({ queryKey }) => queryKey[2] === "notes" }),
        queryClient.invalidateQueries({ queryKey: ["/notifications"] }),
      ]);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

interface ItemProps {
  note: DatabaseNote;
  editing: boolean;
  pending: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (content: string) => void;
  onDelete: () => void;
}

function TimelineItem({ note, editing, pending, onEdit, onCancel, onSave, onDelete }: ItemProps) {
  const t = useTranslations();
  const format = useFormatter();
  const author = note.createdBy?.name ?? t("common.system");
  const dateLabel = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const date = dateLabel(note.createdAt);

  return (
    <li className="group/note relative flex gap-3 pb-5 last:pb-0">
      {/* Linha vertical entre os avatares; a última nota não a tem */}
      <span aria-hidden className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-border group-last/note:hidden" />
      <UserAvatar user={note.createdBy ?? { name: author, photoId: null }} className="shrink-0" />
      <div className="min-w-0 flex-1 rounded-lg border bg-card p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{author}</p>
            <p className="text-xs text-muted-foreground">
              <time dateTime={note.createdAt}>{date}</time>
              {note.editedAt && (
                <span title={dateLabel(note.editedAt)}> · {t("pages.databases.notes.edited")}</span>
              )}
            </p>
          </div>
          {note.canManage && !editing && (
            <div className="flex shrink-0 gap-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("pages.databases.notes.editLabel", { name: author, date })}
                title={t("common.edit")}
                onClick={onEdit}
              >
                <PencilIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("pages.databases.notes.deleteLabel", { name: author, date })}
                title={t("common.delete")}
                onClick={onDelete}
              >
                <Trash2Icon className="text-destructive" />
              </Button>
            </div>
          )}
        </div>
        {editing ? (
          <NoteEditor initial={note.content} pending={pending} onCancel={onCancel} onSave={onSave} />
        ) : (
          <p className="mt-2 text-sm break-words whitespace-pre-wrap">{note.content}</p>
        )}
      </div>
    </li>
  );
}

function NoteEditor({
  initial,
  pending,
  onCancel,
  onSave,
}: {
  initial: string;
  pending: boolean;
  onCancel: () => void;
  onSave: (content: string) => void;
}) {
  const t = useTranslations();
  const [content, setContent] = useState(initial);
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (content.trim()) onSave(content.trim());
      }}
    >
      <Textarea
        rows={3}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={NOTE_MAX_LENGTH}
        aria-label={t("pages.databases.notes.editField")}
        autoFocus
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!content.trim() || pending}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
