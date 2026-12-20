"use client";

import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RecordMeta } from "@/components/data-table/common-columns";
import { EnvironmentBadge } from "@/components/environment-badge";
import { EntitySheet } from "@/components/forms/entity-sheet";
import { OptionSelect } from "@/components/forms/option-select";
import { RecordInfo } from "@/components/forms/record-info";
import { SwitchField } from "@/components/forms/switch-field";
import { INFRA_TYPES, type InfraType } from "@/components/infra-type-badge";
import { OperatingSystemLabel, type OperatingSystemOptionData } from "@/components/operating-system-label";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useOptions } from "@/hooks/use-options";
import { useSaveEntity } from "@/hooks/use-save-entity";
import { isIpAddress } from "@/lib/ip-address";
import { cn } from "@/lib/utils";
import { CloudIcon, ServerIcon } from "lucide-react";

export interface EnvironmentOptionData {
  id: string;
  name: string;
  color: string;
  active: boolean;
}

export interface Server extends RecordMeta {
  id: string;
  name: string;
  ipAddress: string;
  environmentId: string;
  environment: { id: string; name: string; color: string };
  operatingSystemId: string;
  operatingSystem: { id: string; name: string; version: string; logoId: string | null };
  cpuCount: number;
  coresPerSocket: number;
  infraType: InfraType;
  databaseCount: number;
}

const FORM_ID = "server-form";
const MAX_CPU = 1024;

interface Props {
  /** undefined = fechado; null = novo; registo = editar/consultar */
  server: Server | null | undefined;
  readOnly: boolean;
  onClose: () => void;
}

export function ServerForm({ server, readOnly, onClose }: Props) {
  const t = useTranslations();
  const open = server !== undefined;
  const environments = useOptions<EnvironmentOptionData>("/environments", "/options", open);
  const operatingSystems = useOptions<OperatingSystemOptionData>("/operating-systems", "/options", open);

  // Números como texto no formulário (campo vazio possível); convertidos ao gravar
  const count = z
    .string()
    .trim()
    .min(1, t("validation.required"))
    .refine((value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_CPU, {
      message: t("validation.integerRange", { min: 1, max: MAX_CPU }),
    });
  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("validation.required"))
      .max(100, t("validation.maxLength", { max: 100 })),
    ipAddress: z.string().trim().min(1, t("validation.required")).refine(isIpAddress, t("validation.ipAddress")),
    environmentId: z.string().min(1, t("validation.required")),
    operatingSystemId: z.string().min(1, t("validation.required")),
    cpuCount: count,
    coresPerSocket: count,
    infraType: z.enum(INFRA_TYPES),
    active: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: server?.name ?? "",
      ipAddress: server?.ipAddress ?? "",
      environmentId: server?.environmentId ?? "",
      operatingSystemId: server?.operatingSystemId ?? "",
      cpuCount: server ? String(server.cpuCount) : "1",
      coresPerSocket: server ? String(server.coresPerSocket) : "1",
      infraType: server?.infraType ?? "ON_PREM",
      active: server?.active ?? true,
    },
    disabled: readOnly,
  });
  const [cpus, cores] = useWatch({ control: form.control, name: ["cpuCount", "coresPerSocket"] });
  const totalCores = Number(cpus) * Number(cores);

  const save = useSaveEntity({
    resource: "/servers",
    entityId: server?.id,
    form,
    toBody: (values) => ({ ...values, cpuCount: Number(values.cpuCount), coresPerSocket: Number(values.coresPerSocket) }),
    fieldErrors: {
      SERVER_NAME_TAKEN: "name",
      ENVIRONMENT_NOT_FOUND: "environmentId",
      ENVIRONMENT_INACTIVE: "environmentId",
      OPERATING_SYSTEM_NOT_FOUND: "operatingSystemId",
      OPERATING_SYSTEM_INACTIVE: "operatingSystemId",
    },
    onSaved: onClose,
  });

  const title = !server ? t("pages.servers.new") : readOnly ? server.name : t("pages.servers.edit");

  const text = (field: "name" | "ipAddress" | "cpuCount" | "coresPerSocket", label: string, numeric = false) => (
    <Controller
      control={form.control}
      name={field}
      render={({ field: input, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`server-${field}`}>{label}</FieldLabel>
          <Input
            id={`server-${field}`}
            {...input}
            aria-invalid={fieldState.invalid}
            autoFocus={field === "name" && !readOnly}
            className={cn(field === "ipAddress" && "font-mono")}
            {...(numeric && { type: "number", min: 1, max: MAX_CPU, inputMode: "numeric" as const })}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

  return (
    <EntitySheet
      open={open}
      onOpenChange={(value) => !value && onClose()}
      title={title}
      formId={FORM_ID}
      pending={save.isPending}
      readOnly={readOnly}
    >
      <form id={FORM_ID} onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
        <FieldGroup>
          {text("name", t("pages.servers.name"))}
          {text("ipAddress", t("pages.servers.ipAddress"))}
          <Controller
            control={form.control}
            name="environmentId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="server-environment">{t("pages.servers.environment")}</FieldLabel>
                <OptionSelect
                  id="server-environment"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={environments.data}
                  placeholder={t("pages.servers.selectEnvironment")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={server?.environmentId}
                  renderOption={(option) => <EnvironmentBadge environment={option} />}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="operatingSystemId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="server-os">{t("pages.servers.operatingSystem")}</FieldLabel>
                <OptionSelect
                  id="server-os"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={operatingSystems.data}
                  placeholder={t("pages.servers.selectOperatingSystem")}
                  invalid={fieldState.invalid}
                  disabled={readOnly}
                  keepId={server?.operatingSystemId}
                  renderOption={(option) => <OperatingSystemLabel os={option} />}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            {text("cpuCount", t("pages.servers.cpuCount"), true)}
            {text("coresPerSocket", t("pages.servers.coresPerSocket"), true)}
          </div>
          {Number.isFinite(totalCores) && totalCores > 0 && (
            <FieldDescription className="-mt-3">
              {t("pages.servers.totalCoresHint", { cpus: Number(cpus), cores: Number(cores), total: totalCores })}
            </FieldDescription>
          )}
          <Controller
            control={form.control}
            name="infraType"
            render={({ field }) => (
              <Field>
                <FieldLabel id="server-infra-label">{t("pages.servers.infraType")}</FieldLabel>
                <div role="radiogroup" aria-labelledby="server-infra-label" className="grid grid-cols-2 gap-2">
                  {INFRA_TYPES.map((type) => {
                    const checked = field.value === type;
                    const Icon = type === "CLOUD" ? CloudIcon : ServerIcon;
                    return (
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        id={`server-infra-${type}`}
                        disabled={readOnly}
                        onClick={() => field.onChange(type)}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
                          checked ? "border-brand bg-brand/15 font-medium" : "hover:bg-muted",
                        )}
                      >
                        <Icon className="size-4" />
                        {t(`pages.servers.infra.${type}`)}
                      </button>
                    );
                  })}
                </div>
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <SwitchField
                id="server-active"
                label={t("common.active")}
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={readOnly}
              />
            )}
          />
          {server && <RecordInfo record={server} />}
        </FieldGroup>
      </form>
    </EntitySheet>
  );
}
