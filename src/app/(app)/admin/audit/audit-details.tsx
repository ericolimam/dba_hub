"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MODULES, type ModuleKey } from "@/lib/session-user";
import type messages from "../../../../../messages/pt.json";
import { ActionBadge, type AuditEntry } from "./audit-shared";

/** Campos que não interessam no detalhe (identificadores internos repetidos). */
const HIDDEN_FIELDS = new Set(["id"]);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ACTIONS = ["view", "create", "edit", "delete"] as const;

type FieldKey = keyof (typeof messages)["pages"]["audit"]["fields"];
const isModuleKey = (value: string): value is ModuleKey => (MODULES as readonly string[]).includes(value);
const isAction = (value: string): value is (typeof ACTIONS)[number] => (ACTIONS as readonly string[]).includes(value);

interface Props {
  entry: AuditEntry | undefined;
  onClose: () => void;
}

/** Detalhe de um registo de auditoria: quem, quando, e a diferença campo a campo (antes / depois). */
export function AuditDetails({ entry, onClose }: Props) {
  const t = useTranslations();
  const format = useFormatter();

  const label = (field: string) => {
    if (field.startsWith("permissions.")) {
      const key = field.slice("permissions.".length);
      return t("pages.audit.permissionsOf", { module: isModuleKey(key) ? t(`modules.${key}`) : key });
    }
    const fieldKey = field as FieldKey;
    return t.has(`pages.audit.fields.${fieldKey}`) ? t(`pages.audit.fields.${fieldKey}`) : field;
  };

  const value = (field: string, raw: unknown) => {
    if (raw === undefined || raw === null || raw === "") return <span className="text-muted-foreground">—</span>;
    if (field === "passwordChanged") return t("pages.audit.passwordChanged");
    if (field === "active" && typeof raw === "boolean") return raw ? t("common.active") : t("common.inactive");
    if (field.startsWith("permissions.") && typeof raw === "string") {
      return raw
        .split(",")
        .map((action) => (isAction(action) ? t(`permissions.${action}`) : action))
        .join(", ");
    }
    if (typeof raw === "boolean") return raw ? "✓" : "✗";
    if (typeof raw === "string" && ISO_DATE.test(raw)) {
      return format.dateTime(new Date(raw), { dateStyle: "short", timeStyle: "short" });
    }
    if (typeof raw === "object" && "name" in raw && typeof raw.name === "string") return raw.name;
    // Listas de registos (ex.: aplicações de uma base de dados): os nomes separados por vírgulas
    if (Array.isArray(raw) && raw.every((item) => item && typeof item === "object" && typeof item.name === "string")) {
      return raw.length === 0 ? <span className="text-muted-foreground">—</span> : raw.map((item) => item.name).join(", ");
    }
    return typeof raw === "string" ? raw : JSON.stringify(raw);
  };

  const before = entry?.before ?? {};
  const after = entry?.after ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((field) => !HIDDEN_FIELDS.has(field));
  const showBefore = entry?.action !== "CREATE";
  const showAfter = entry?.action !== "DELETE";

  return (
    <Sheet open={entry !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 data-[side=right]:sm:max-w-2xl">
        <SheetHeader className="border-b">
          <SheetTitle>{t("pages.audit.details")}</SheetTitle>
        </SheetHeader>
        {entry && (
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <dt className="text-muted-foreground">{t("pages.audit.occurredAt")}</dt>
              <dd className="tabular-nums">
                {format.dateTime(new Date(entry.occurredAt), { dateStyle: "medium", timeStyle: "medium" })}
              </dd>
              <dt className="text-muted-foreground">{t("pages.audit.user")}</dt>
              <dd>{entry.userName}</dd>
              <dt className="text-muted-foreground">{t("pages.audit.action")}</dt>
              <dd>
                <ActionBadge action={entry.action} />
              </dd>
              <dt className="text-muted-foreground">{t("pages.audit.module")}</dt>
              <dd>{t(`modules.${entry.module}`)}</dd>
              {entry.entityLabel && (
                <>
                  <dt className="text-muted-foreground">{t("pages.audit.entity")}</dt>
                  <dd>{entry.entityLabel}</dd>
                </>
              )}
            </dl>

            {fields.length === 0 ? (
              entry.action !== "LOGIN" && <p className="text-sm text-muted-foreground">{t("pages.audit.noChanges")}</p>
            ) : (
              <div className="overflow-hidden rounded-lg border">
                <table className="w-full text-sm" id="audit-diff">
                  <thead className="bg-muted/50">
                    <tr className="border-b text-left">
                      <th className="px-3 py-2 font-medium">{t("pages.audit.field")}</th>
                      {showBefore && <th className="px-3 py-2 font-medium">{t("pages.audit.before")}</th>}
                      {showAfter && <th className="px-3 py-2 font-medium">{t("pages.audit.after")}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {fields.map((field) => (
                      <tr key={field} className="align-top">
                        <td className="px-3 py-1.5 text-muted-foreground">{label(field)}</td>
                        {showBefore && (
                          <td className="px-3 py-1.5 break-all text-red-700 dark:text-red-400">{value(field, before[field])}</td>
                        )}
                        {showAfter && (
                          <td className="px-3 py-1.5 break-all text-emerald-700 dark:text-emerald-400">
                            {value(field, after[field])}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
