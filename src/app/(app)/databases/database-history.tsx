"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { PencilIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react";
import { ConfirmDialog } from "@/components/data-table/confirm-dialog";
import { MultiSearchSelect } from "@/components/forms/multi-search-select";
import { OptionSelect } from "@/components/forms/option-select";
import { SwitchField } from "@/components/forms/switch-field";
import { OperatingSystemLabel, type OperatingSystemOptionData } from "@/components/operating-system-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useOptions, type NamedOption } from "@/hooks/use-options";
import { ApiError, api } from "@/lib/api-client";
import type { Database } from "./database-form";

type Ref = { id: string; name: string };

interface VersionEntryBase {
  id: string;
  appliedAt: string | null;
  notes: string | null;
  isCurrent: boolean;
  createdAt: string;
  createdBy: Ref | null;
}
interface DbmsVersionEntry extends VersionEntryBase {
  version: string;
}
interface OsVersionEntry extends VersionEntryBase {
  operatingSystemId: string;
  operatingSystem: { id: string; name: string; version: string; logoId: string | null };
}
interface ServiceEntry {
  serviceId: string;
  service: Ref;
  notes: string | null;
  createdAt: string;
}

interface HostedDatabaseEntry {
  id: string;
  name: string;
  notes: string | null;
  applications: Ref[];
  createdAt: string;
  createdBy: Ref | null;
}

type SublistPath = "hosted-databases" | "dbms-versions" | "os-versions" | "services";

/** Linhas de uma sublista do banco de dados. A chave começa por "/databases" para a lista também se atualizar. */
function useSublist<T>(databaseId: string, path: SublistPath) {
  return useQuery({
    queryKey: ["/databases", databaseId, path],
    queryFn: () => api.get<{ data: T[] }>(`/databases/${databaseId}/${path}`),
    select: (result) => result.data,
  });
}

/** Número de bases de dados registadas (no separador), sempre atualizado com a sublista. */
export function useHostedDatabaseCount(databaseId: string | undefined) {
  const query = useQuery({
    queryKey: ["/databases", databaseId, "hosted-databases"],
    queryFn: () => api.get<{ data: HostedDatabaseEntry[] }>(`/databases/${databaseId}/hosted-databases`),
    select: (result) => result.data.length,
    enabled: !!databaseId,
  });
  return query.data;
}

/** Gravação numa sublista: toast, atualização da sublista e da lista de bancos de dados, e erros por código. */
function useSublistMutation<TInput>(
  request: (input: TInput) => Promise<unknown>,
  options: { onSuccess?: () => void; onError?: (error: unknown) => boolean } = {},
) {
  const t = useTranslations("common");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: async () => {
      toast.success(t("saved"));
      await queryClient.invalidateQueries({ queryKey: ["/databases"] });
      options.onSuccess?.();
    },
    onError: (error) => {
      if (!options.onError?.(error)) toast.error(errorMessage(error));
    },
  });
}

/** Data AAAA-MM-DD guardada à meia-noite UTC: mostrada sem fuso, para não mudar de dia. */
function useDateLabel() {
  const format = useFormatter();
  return (value: string | null) =>
    value ? format.dateTime(new Date(value), { dateStyle: "medium", timeZone: "UTC" }) : "—";
}

// ---------------------------------------------------------------------------------------------
// Histórico de versões (SGBD e SO)
// ---------------------------------------------------------------------------------------------

type VersionKind = "dbms" | "os";

interface TabProps {
  database: Database;
  readOnly: boolean;
}

export function DbmsVersionsTab(props: TabProps) {
  return <VersionHistory {...props} kind="dbms" />;
}

export function OsVersionsTab(props: TabProps) {
  return <VersionHistory {...props} kind="os" />;
}

function VersionHistory({ database, readOnly, kind }: TabProps & { kind: VersionKind }) {
  const t = useTranslations();
  const dateLabel = useDateLabel();
  const path = kind === "dbms" ? "dbms-versions" : "os-versions";
  const url = `/databases/${database.id}/${path}`;
  const entries = useSublist<DbmsVersionEntry | OsVersionEntry>(database.id, path);
  // undefined = editor fechado; null = nova entrada
  const [editing, setEditing] = useState<DbmsVersionEntry | OsVersionEntry | null | undefined>(undefined);
  const [toDelete, setToDelete] = useState<DbmsVersionEntry | OsVersionEntry | null>(null);

  const labelOf = (entry: DbmsVersionEntry | OsVersionEntry) =>
    "version" in entry ? entry.version : `${entry.operatingSystem.name} ${entry.operatingSystem.version}`;

  const markCurrent = useSublistMutation((id: string) => api.patch(`${url}/${id}`, { isCurrent: true }));
  const remove = useSublistMutation((id: string) => api.delete(`${url}/${id}`), {
    onSuccess: () => setToDelete(null),
  });

  return (
    <section className="space-y-3">
      <SublistHeader
        hint={t(`pages.databases.history.${kind}Hint`)}
        addLabel={t("pages.databases.history.add")}
        onAdd={readOnly || editing !== undefined ? undefined : () => setEditing(null)}
      />
      {editing !== undefined && (
        <VersionEditor
          key={editing?.id ?? "new"}
          kind={kind}
          url={url}
          entry={editing}
          isFirst={(entries.data?.length ?? 0) === 0}
          onDone={() => setEditing(undefined)}
        />
      )}
      <SublistTable
        loading={entries.isLoading}
        empty={entries.data?.length === 0}
        head={
          <>
            <TableHead>
              {kind === "dbms" ? t("pages.databases.history.version") : t("pages.databases.history.operatingSystem")}
            </TableHead>
            <TableHead>{t("pages.databases.history.appliedAt")}</TableHead>
            <TableHead>{t("pages.databases.history.notes")}</TableHead>
            <TableHead className="w-0" />
          </>
        }
      >
        {entries.data?.map((entry) => (
          <TableRow key={entry.id} data-current={entry.isCurrent || undefined}>
            <TableCell className="font-medium">
              <span className="inline-flex items-center gap-2">
                {"version" in entry ? entry.version : <OperatingSystemLabel os={entry.operatingSystem} />}
                {entry.isCurrent && <CurrentBadge />}
              </span>
            </TableCell>
            <TableCell className="whitespace-nowrap">{dateLabel(entry.appliedAt)}</TableCell>
            <TableCell className="max-w-56 truncate text-muted-foreground" title={entry.notes ?? undefined}>
              {entry.notes}
            </TableCell>
            <TableCell>
              {!readOnly && (
                <RowActions
                  label={labelOf(entry)}
                  onMarkCurrent={entry.isCurrent ? undefined : () => markCurrent.mutate(entry.id)}
                  onEdit={() => setEditing(entry)}
                  onDelete={() => setToDelete(entry)}
                  pending={markCurrent.isPending}
                />
              )}
            </TableCell>
          </TableRow>
        ))}
      </SublistTable>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("confirm.deleteTitle")}
        description={
          toDelete
            ? `${t("confirm.deleteDescription", { name: labelOf(toDelete) })}${toDelete.isCurrent ? ` ${t("pages.databases.history.deleteCurrent")}` : ""}`
            : ""
        }
        confirmLabel={t("common.delete")}
        pending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
      />
    </section>
  );
}

function VersionEditor({
  kind,
  url,
  entry,
  isFirst,
  onDone,
}: {
  kind: VersionKind;
  url: string;
  entry: DbmsVersionEntry | OsVersionEntry | null;
  isFirst: boolean;
  onDone: () => void;
}) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const operatingSystems = useOptions<OperatingSystemOptionData>("/operating-systems", "/options", kind === "os");
  const idPrefix = `${kind}-version`;

  const schema = z.object({
    // Versão (SGBD) ou id do SO, conforme o histórico
    subject: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(50, t("validation.maxLength", { max: 50 })),
    appliedAt: z.string(),
    notes: z.string().max(500, t("validation.maxLength", { max: 500 })),
    isCurrent: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      subject: entry ? ("version" in entry ? entry.version : entry.operatingSystemId) : "",
      appliedAt: entry?.appliedAt?.slice(0, 10) ?? "",
      notes: entry?.notes ?? "",
      // A primeira entrada é sempre a atual; uma nova entrada costuma ser a versão em uso
      isCurrent: entry?.isCurrent ?? true,
    },
  });

  const save = useSublistMutation(
    (values: Values) => {
      const body = {
        [kind === "dbms" ? "version" : "operatingSystemId"]: values.subject.trim(),
        appliedAt: values.appliedAt || null,
        notes: values.notes.trim() || null,
        isCurrent: values.isCurrent,
      };
      return entry ? api.patch(`${url}/${entry.id}`, body) : api.post(url, body);
    },
    {
      onSuccess: onDone,
      onError: (error) => {
        const code = error instanceof ApiError ? error.code : "";
        if (!["OPERATING_SYSTEM_INACTIVE", "OPERATING_SYSTEM_NOT_FOUND"].includes(code)) return false;
        form.setError("subject", { message: errorMessage(error) }, { shouldFocus: true });
        return true;
      },
    },
  );

  // A entrada atual só deixa de o ser quando outra é marcada como atual
  const currentLocked = entry?.isCurrent === true || (!entry && isFirst);

  return (
    <EditorCard
      title={entry ? t("pages.databases.history.editEntry") : t("pages.databases.history.newEntry")}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onCancel={onDone}
      pending={save.isPending}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="subject"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${idPrefix}-subject`}>
                {kind === "dbms" ? t("pages.databases.history.version") : t("pages.databases.history.operatingSystem")}
              </FieldLabel>
              {kind === "dbms" ? (
                <Input
                  id={`${idPrefix}-subject`}
                  {...field}
                  aria-invalid={fieldState.invalid}
                  placeholder={t("pages.databases.history.versionPlaceholder")}
                  autoFocus
                />
              ) : (
                <OptionSelect
                  id={`${idPrefix}-subject`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={operatingSystems.data}
                  placeholder={t("pages.servers.selectOperatingSystem")}
                  invalid={fieldState.invalid}
                  keepId={entry && "operatingSystemId" in entry ? entry.operatingSystemId : undefined}
                  renderOption={(option) => <OperatingSystemLabel os={option} />}
                />
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="appliedAt"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${idPrefix}-applied`}>{t("pages.databases.history.appliedAt")}</FieldLabel>
              <Input id={`${idPrefix}-applied`} type="date" {...field} />
            </Field>
          )}
        />
      </div>
      <Controller
        control={form.control}
        name="notes"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={`${idPrefix}-notes`}>{t("pages.databases.history.notes")}</FieldLabel>
            <Input id={`${idPrefix}-notes`} {...field} aria-invalid={fieldState.invalid} />
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="isCurrent"
        render={({ field }) => (
          <div className="space-y-1">
            <SwitchField
              id={`${idPrefix}-current`}
              label={t("pages.databases.history.current")}
              checked={currentLocked || field.value}
              onCheckedChange={field.onChange}
              disabled={currentLocked}
            />
            {currentLocked && <FieldDescription>{t("pages.databases.history.currentLocked")}</FieldDescription>}
          </div>
        )}
      />
    </EditorCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Bases de dados da instância
// ---------------------------------------------------------------------------------------------

export function HostedDatabasesTab({ database, readOnly }: TabProps) {
  const t = useTranslations();
  const format = useFormatter();
  const url = `/databases/${database.id}/hosted-databases`;
  const entries = useSublist<HostedDatabaseEntry>(database.id, "hosted-databases");
  const [editing, setEditing] = useState<HostedDatabaseEntry | null | undefined>(undefined);
  const [toDelete, setToDelete] = useState<HostedDatabaseEntry | null>(null);
  const [filter, setFilter] = useState("");
  const remove = useSublistMutation((id: string) => api.delete(`${url}/${id}`), {
    onSuccess: () => setToDelete(null),
  });
  // O filtro procura no nome da base de dados e nas aplicações
  const term = filter.trim().toLowerCase();
  const visible = (entries.data ?? []).filter(
    (entry) =>
      entry.name.toLowerCase().includes(term) ||
      entry.applications.some((application) => application.name.toLowerCase().includes(term)),
  );

  return (
    <section className="space-y-3">
      <SublistHeader
        hint={t("pages.databases.hosted.hint", { server: database.server.name })}
        addLabel={t("pages.databases.hosted.add")}
        onAdd={readOnly || editing !== undefined ? undefined : () => setEditing(null)}
      />
      {editing !== undefined && (
        <HostedDatabaseEditor
          key={editing?.id ?? "new"}
          url={url}
          entry={editing}
          onDone={() => setEditing(undefined)}
        />
      )}
      {(entries.data?.length ?? 0) > 5 && (
        <Input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t("pages.databases.hosted.filter")}
          aria-label={t("pages.databases.hosted.filter")}
          className="h-8"
        />
      )}
      <SublistTable
        loading={entries.isLoading}
        empty={visible.length === 0}
        head={
          <>
            <TableHead>{t("pages.databases.hosted.name")}</TableHead>
            <TableHead>{t("pages.databases.hosted.applications")}</TableHead>
            <TableHead>{t("pages.databases.history.notes")}</TableHead>
            <TableHead>{t("common.createdAt")}</TableHead>
            <TableHead className="w-0" />
          </>
        }
      >
        {visible.map((entry) => (
          <TableRow key={entry.id}>
            <TableCell className="font-medium">{entry.name}</TableCell>
            <TableCell>
              {entry.applications.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <span className="flex max-w-64 flex-wrap gap-1">
                  {entry.applications.map((application) => (
                    <Badge key={application.id} variant="secondary" className="font-normal">
                      {application.name}
                    </Badge>
                  ))}
                </span>
              )}
            </TableCell>
            <TableCell className="max-w-56 truncate text-muted-foreground" title={entry.notes ?? undefined}>
              {entry.notes}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {format.dateTime(new Date(entry.createdAt), { dateStyle: "medium" })}
            </TableCell>
            <TableCell>
              {!readOnly && (
                <RowActions label={entry.name} onEdit={() => setEditing(entry)} onDelete={() => setToDelete(entry)} />
              )}
            </TableCell>
          </TableRow>
        ))}
      </SublistTable>
      {(entries.data?.length ?? 0) > 0 && (
        <p className="text-right text-xs text-muted-foreground">
          {t("pages.databases.hosted.total", { count: entries.data?.length ?? 0 })}
        </p>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("confirm.deleteTitle")}
        description={toDelete ? t("confirm.deleteDescription", { name: toDelete.name }) : ""}
        confirmLabel={t("common.delete")}
        pending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
      />
    </section>
  );
}

function HostedDatabaseEditor({
  url,
  entry,
  onDone,
}: {
  url: string;
  entry: HostedDatabaseEntry | null;
  onDone: () => void;
}) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(128, t("validation.maxLength", { max: 128 })),
    notes: z.string().max(500, t("validation.maxLength", { max: 500 })),
    applicationIds: z.array(z.string()),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: entry?.name ?? "",
      notes: entry?.notes ?? "",
      applicationIds: entry?.applications.map((application) => application.id) ?? [],
    },
  });
  const applications = useOptions("/applications");
  // Aplicações ativas, mais as já associadas se entretanto tiverem sido inativadas
  const applicationOptions = applications.data?.filter(
    (option) => option.active || entry?.applications.some((application) => application.id === option.id),
  );

  const save = useSublistMutation(
    (values: Values) => {
      const body = {
        name: values.name.trim(),
        notes: values.notes.trim() || null,
        applicationIds: values.applicationIds,
      };
      return entry ? api.patch(`${url}/${entry.id}`, body) : api.post(url, body);
    },
    {
      // Ao adicionar, o editor fica aberto e vazio para registar a próxima base de dados
      onSuccess: () =>
        entry ? onDone() : form.reset({ name: "", notes: "", applicationIds: [] }, { keepDefaultValues: false }),
      onError: (error) => {
        if (!(error instanceof ApiError) || error.code !== "HOSTED_DATABASE_NAME_TAKEN") return false;
        form.setError("name", { message: errorMessage(error) }, { shouldFocus: true });
        return true;
      },
    },
  );

  return (
    <EditorCard
      title={entry ? entry.name : t("pages.databases.hosted.add")}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onCancel={onDone}
      pending={save.isPending}
      cancelLabel={entry ? undefined : t("common.close")}
    >
      <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="hosted-database-name">{t("pages.databases.hosted.name")}</FieldLabel>
              <Input id="hosted-database-name" {...field} aria-invalid={fieldState.invalid} autoFocus />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="hosted-database-notes">{t("pages.databases.history.notes")}</FieldLabel>
              <Input id="hosted-database-notes" {...field} aria-invalid={fieldState.invalid} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </div>
      <Controller
        control={form.control}
        name="applicationIds"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="hosted-database-applications">{t("pages.databases.hosted.applications")}</FieldLabel>
            <MultiSearchSelect
              id="hosted-database-applications"
              value={field.value}
              onChange={field.onChange}
              options={applicationOptions}
              placeholder={t("pages.databases.hosted.applicationsPlaceholder")}
              emptyText={t("pages.databases.hosted.noApplications")}
              openLabel={t("pages.databases.hosted.openApplications")}
              removeLabel={(name) => t("pages.databases.hosted.removeApplication", { name })}
              aria-invalid={fieldState.invalid}
            />
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />
      {!entry && <FieldDescription>{t("pages.databases.hosted.keepOpen")}</FieldDescription>}
    </EditorCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Serviços associados
// ---------------------------------------------------------------------------------------------

export function ServicesTab({ database, readOnly }: TabProps) {
  const t = useTranslations();
  const dateLabel = useFormatter();
  const url = `/databases/${database.id}/services`;
  const entries = useSublist<ServiceEntry>(database.id, "services");
  const [editing, setEditing] = useState<ServiceEntry | null | undefined>(undefined);
  const [toDelete, setToDelete] = useState<ServiceEntry | null>(null);
  const remove = useSublistMutation((serviceId: string) => api.delete(`${url}/${serviceId}`), {
    onSuccess: () => setToDelete(null),
  });

  return (
    <section className="space-y-3">
      <SublistHeader
        hint={t("pages.databases.history.servicesHint")}
        addLabel={t("pages.databases.history.addService")}
        onAdd={readOnly || editing !== undefined ? undefined : () => setEditing(null)}
      />
      {editing !== undefined && (
        <ServiceEditor
          key={editing?.serviceId ?? "new"}
          url={url}
          entry={editing}
          linked={(entries.data ?? []).map((entry) => entry.serviceId)}
          onDone={() => setEditing(undefined)}
        />
      )}
      <SublistTable
        loading={entries.isLoading}
        empty={entries.data?.length === 0}
        head={
          <>
            <TableHead>{t("pages.databases.history.service")}</TableHead>
            <TableHead>{t("pages.databases.history.notes")}</TableHead>
            <TableHead>{t("pages.databases.history.linkedAt")}</TableHead>
            <TableHead className="w-0" />
          </>
        }
      >
        {entries.data?.map((entry) => (
          <TableRow key={entry.serviceId}>
            <TableCell className="font-medium">{entry.service.name}</TableCell>
            <TableCell className="max-w-56 truncate text-muted-foreground" title={entry.notes ?? undefined}>
              {entry.notes}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {dateLabel.dateTime(new Date(entry.createdAt), { dateStyle: "medium" })}
            </TableCell>
            <TableCell>
              {!readOnly && (
                <RowActions
                  label={entry.service.name}
                  onEdit={() => setEditing(entry)}
                  onDelete={() => setToDelete(entry)}
                />
              )}
            </TableCell>
          </TableRow>
        ))}
      </SublistTable>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("pages.databases.history.unlinkTitle")}
        description={toDelete ? t("pages.databases.history.unlinkDescription", { name: toDelete.service.name }) : ""}
        confirmLabel={t("pages.databases.history.unlink")}
        pending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.serviceId)}
      />
    </section>
  );
}

function ServiceEditor({
  url,
  entry,
  linked,
  onDone,
}: {
  url: string;
  entry: ServiceEntry | null;
  linked: string[];
  onDone: () => void;
}) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const services = useOptions<NamedOption>("/services", "/options", !entry);
  // Só os serviços ainda não associados
  const available = services.data?.filter((service) => !linked.includes(service.id));

  const schema = z.object({
    serviceId: z.string().min(1, t("validation.required")),
    notes: z.string().max(500, t("validation.maxLength", { max: 500 })),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { serviceId: entry?.serviceId ?? "", notes: entry?.notes ?? "" },
  });

  const save = useSublistMutation(
    (values: Values) => {
      const notes = values.notes.trim() || null;
      return entry ? api.patch(`${url}/${entry.serviceId}`, { notes }) : api.post(url, { serviceId: values.serviceId, notes });
    },
    {
      onSuccess: onDone,
      onError: (error) => {
        const code = error instanceof ApiError ? error.code : "";
        if (!["DATABASE_SERVICE_EXISTS", "SERVICE_INACTIVE", "SERVICE_NOT_FOUND"].includes(code)) return false;
        form.setError("serviceId", { message: errorMessage(error) }, { shouldFocus: true });
        return true;
      },
    },
  );

  return (
    <EditorCard
      title={entry ? entry.service.name : t("pages.databases.history.addService")}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onCancel={onDone}
      pending={save.isPending}
    >
      {!entry && (
        <Controller
          control={form.control}
          name="serviceId"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="database-service">{t("pages.databases.history.service")}</FieldLabel>
              <OptionSelect
                id="database-service"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={available}
                placeholder={t("pages.databases.history.selectService")}
                invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      )}
      <Controller
        control={form.control}
        name="notes"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="database-service-notes">{t("pages.databases.history.notes")}</FieldLabel>
            <Input id="database-service-notes" {...field} aria-invalid={fieldState.invalid} autoFocus={!!entry} />
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />
    </EditorCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Peças comuns
// ---------------------------------------------------------------------------------------------

function SublistHeader({ hint, addLabel, onAdd }: { hint: string; addLabel: string; onAdd?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">{hint}</p>
      {onAdd && (
        <Button size="sm" onClick={onAdd}>
          <PlusIcon />
          {addLabel}
        </Button>
      )}
    </div>
  );
}

function SublistTable({
  loading,
  empty,
  head,
  children,
}: {
  loading: boolean;
  empty: boolean;
  head: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("pages.databases.history");
  if (loading) return <Skeleton className="h-24 w-full" />;
  if (empty) {
    return <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t("empty")}</p>;
  }
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>{head}</TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

function EditorCard({
  title,
  onSubmit,
  onCancel,
  pending,
  cancelLabel,
  children,
}: {
  title: string;
  onSubmit: (event: React.FormEvent) => void;
  onCancel: () => void;
  pending: boolean;
  /** Ex.: "Fechar" num editor que fica aberto para várias entradas. */
  cancelLabel?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("common");
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-3 rounded-lg border border-l-4 border-l-brand bg-muted/40 p-3"
      aria-label={title}
    >
      <p className="text-sm font-medium">{title}</p>
      {children}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
          {cancelLabel ?? t("cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

function CurrentBadge() {
  const t = useTranslations("pages.databases.history");
  return <Badge className="bg-brand text-brand-foreground">{t("current")}</Badge>;
}

function RowActions({
  label,
  onMarkCurrent,
  onEdit,
  onDelete,
  pending,
}: {
  label: string;
  onMarkCurrent?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  pending?: boolean;
}) {
  const t = useTranslations();
  return (
    <div className="flex justify-end gap-0.5">
      {onMarkCurrent && (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onMarkCurrent}
          disabled={pending}
          aria-label={`${t("pages.databases.history.markCurrent")}: ${label}`}
          title={t("pages.databases.history.markCurrent")}
        >
          <StarIcon />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onEdit}
        aria-label={`${t("common.edit")}: ${label}`}
        title={t("common.edit")}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        className="text-destructive hover:text-destructive"
        onClick={onDelete}
        aria-label={`${t("common.delete")}: ${label}`}
        title={t("common.delete")}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}
