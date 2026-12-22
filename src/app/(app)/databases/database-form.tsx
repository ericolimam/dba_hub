"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EntityLogo } from "@/components/entity-logo";
import { EnvironmentBadge } from "@/components/environment-badge";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { OptionSelect } from "@/components/forms/option-select";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useOptions } from "@/hooks/use-options";
import { useSaveEntity } from "@/hooks/use-save-entity";
import { cn } from "@/lib/utils";
import {
  DbmsVersionsTab,
  HostedDatabasesTab,
  OsVersionsTab,
  ServicesTab,
  useHostedDatabaseCount,
} from "./database-history";
import { DatabaseNotesTab } from "./database-notes";

type Ref = { id: string; name: string };

export interface Database extends RecordMeta {
  id: string;
  name: string;
  serverId: string;
  server: { id: string; name: string; ipAddress: string };
  environment: { id: string; name: string; color: string };
  dbmsId: string;
  dbms: { id: string; name: string; logoId: string | null };
  description: string | null;
  isBackup: boolean;
  isReplica: boolean;
  currentDbmsVersion: string | null;
  currentOperatingSystem: { id: string; name: string; version: string; logoId: string | null } | null;
  services: Ref[];
  hostedDatabaseCount: number;
}

/** Servidor tal como `GET /servers/options` o devolve. */
export interface ServerOptionData {
  id: string;
  name: string;
  ipAddress: string;
  active: boolean;
  environment: { name: string; color: string };
}

export interface DbmsOptionData {
  id: string;
  name: string;
  logoId: string | null;
  active: boolean;
}

const TABS = ["details", "hostedDatabases", "dbmsVersions", "osVersions", "services", "notes"] as const;
export type Tab = (typeof TABS)[number];

const FORM_ID = "database-form";

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  database: Database | null | undefined;
  readOnly: boolean;
  onClose: () => void;
  /** Depois de criar, o painel reabre o registo para se registarem as versões e os serviços. */
  onCreated: (database: Database) => void;
  initialTab?: Tab;
}

export function DatabaseForm({ database, readOnly, onClose, onCreated, initialTab = "details" }: Props) {
  const t = useTranslations();
  const open = database !== undefined;
  const [tab, setTab] = useState<Tab>(database ? initialTab : "details");
  const servers = useOptions<ServerOptionData>("/servers", "/options", open);
  const dbms = useOptions<DbmsOptionData>("/dbms", "/options", open);
  const hostedCount = useHostedDatabaseCount(database?.id);

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    serverId: z.string().min(1, t("validation.required")),
    dbmsId: z.string().min(1, t("validation.required")),
    description: z.string().max(2000, t("validation.maxLength", { max: 2000 })),
    isBackup: z.boolean(),
    isReplica: z.boolean(),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: database?.name ?? "",
      serverId: database?.serverId ?? "",
      dbmsId: database?.dbmsId ?? "",
      description: database?.description ?? "",
      isBackup: database?.isBackup ?? false,
      isReplica: database?.isReplica ?? false,
      active: database?.active ?? true,
    },
    disabled: readOnly,
  });
  const serverId = useWatch({ control: form.control, name: "serverId" });
  // O ambiente vem sempre do servidor escolhido
  const environment =
    servers.data?.find((server) => server.id === serverId)?.environment ??
    (database && serverId === database.serverId ? database.environment : undefined);

  const save = useSaveEntity<Values, Database>({
    resource: "/databases",
    entityId: database?.id,
    form,
    toBody: (values) => ({ ...values, description: values.description.trim() || null }),
    fieldErrors: {
      DATABASE_NAME_TAKEN: "name",
      SERVER_NOT_FOUND: "serverId",
      SERVER_INACTIVE: "serverId",
      DBMS_NOT_FOUND: "dbmsId",
      DBMS_INACTIVE: "dbmsId",
    },
    onSaved: (saved) => (database ? onClose() : onCreated(saved)),
  });

  const title = !database ? t("pages.databases.new") : readOnly ? database.name : t("pages.databases.edit");

  return (
    <EntitySheet
      open={open}
      onOpenChange={(value) => !value && onClose()}
      title={title}
      description={database ? `${database.server.name} · ${database.dbms.name}` : undefined}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
      size={database ? "wide" : "default"}
      hideSave={tab !== "details"}
    >
      {database && (
        <div role="tablist" aria-label={t("pages.databases.edit")} className="mb-4 flex flex-wrap gap-1 border-b">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`database-tab-${key}`}
              aria-selected={tab === key}
              aria-controls={key === "details" ? FORM_ID : `database-panel-${key}`}
              onClick={() => setTab(key)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                tab === key
                  ? "border-brand font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`pages.databases.tabs.${key}`)}
              {key === "hostedDatabases" && !!hostedCount && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
                  {hostedCount}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* O formulário fica montado (escondido) para não perder alterações ao mudar de separador */}
      <form
        id={FORM_ID}
        role={database ? "tabpanel" : undefined}
        aria-labelledby={database ? "database-tab-details" : undefined}
        hidden={tab !== "details"}
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
        noValidate
      >
        <FieldGroup>
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="database-name">{t("pages.databases.name")}</FieldLabel>
                <Input id="database-name" {...field} aria-invalid={fieldState.invalid} autoFocus={!readOnly} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="serverId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="database-server">{t("pages.databases.server")}</FieldLabel>
                <OptionSelect
                  id="database-server"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={servers.data}
                  placeholder={t("pages.databases.selectServer")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={database?.serverId}
                  renderOption={(option) => (
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: option.environment.color }}
                        aria-hidden
                      />
                      {option.name}
                      <span className="font-mono text-xs text-muted-foreground">{option.ipAddress}</span>
                    </span>
                  )}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Field>
            <FieldLabel>{t("pages.databases.environment")}</FieldLabel>
            <div className="flex min-h-8 items-center">
              {environment ? (
                <EnvironmentBadge environment={environment} />
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>
            <FieldDescription>{t("pages.databases.environmentHint")}</FieldDescription>
          </Field>
          <Controller
            control={form.control}
            name="dbmsId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="database-dbms">{t("pages.databases.dbms")}</FieldLabel>
                <OptionSelect
                  id="database-dbms"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={dbms.data}
                  placeholder={t("pages.databases.selectDbms")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={database?.dbmsId}
                  renderOption={(option) => (
                    <span className="inline-flex items-center gap-2">
                      <EntityLogo name={option.name} logoId={option.logoId} className="size-5 text-[8px]" />
                      {option.name}
                    </span>
                  )}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="database-description">{t("common.description")}</FieldLabel>
                <Textarea id="database-description" rows={3} {...field} aria-invalid={fieldState.invalid} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="isBackup"
              render={({ field }) => (
                <Field orientation="horizontal" data-disabled={readOnly || undefined}>
                  <Checkbox
                    id="database-backup"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked)}
                    disabled={readOnly}
                    aria-describedby="database-backup-description"
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="database-backup">{t("pages.databases.backup")}</FieldLabel>
                    <FieldDescription id="database-backup-description">
                      {t("pages.databases.backupDescription")}
                    </FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="isReplica"
              render={({ field }) => (
                <Field orientation="horizontal" data-disabled={readOnly || undefined}>
                  <Checkbox
                    id="database-replica"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked)}
                    disabled={readOnly}
                    aria-describedby="database-replica-description"
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="database-replica">{t("pages.databases.replica")}</FieldLabel>
                    <FieldDescription id="database-replica-description">
                      {t("pages.databases.replicaDescription")}
                    </FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          </div>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="database-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {database && <RecordInfo record={database} />}
          {!database && <FieldDescription>{t("pages.databases.historyAfterCreate")}</FieldDescription>}
        </FieldGroup>
      </form>

      {database && tab !== "details" && (
        <div role="tabpanel" id={`database-panel-${tab}`} aria-labelledby={`database-tab-${tab}`}>
          {tab === "hostedDatabases" && <HostedDatabasesTab database={database} readOnly={readOnly} />}
          {tab === "dbmsVersions" && <DbmsVersionsTab database={database} readOnly={readOnly} />}
          {tab === "osVersions" && <OsVersionsTab database={database} readOnly={readOnly} />}
          {tab === "services" && <ServicesTab database={database} readOnly={readOnly} />}
          {tab === "notes" && <DatabaseNotesTab databaseId={database.id} />}
        </div>
      )}
    </EntitySheet>
  );
}
