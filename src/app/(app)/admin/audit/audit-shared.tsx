"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { MODULES, isViewOnly } from "@/lib/session-user";
import { cn } from "@/lib/utils";

export const AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE", "LOGIN"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
// Os módulos só de consulta (ex.: infraestrutura) não registam auditoria
export const AUDIT_MODULES = [...MODULES.filter((module) => !isViewOnly(module)), "auth"] as const;
export type AuditModule = (typeof AUDIT_MODULES)[number];

export interface AuditEntry {
  id: string;
  occurredAt: string;
  userId: string | null;
  userName: string;
  module: AuditModule;
  action: AuditAction;
  entityId: string | null;
  entityLabel: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

const ACTION_STYLES: Record<AuditAction, string> = {
  CREATE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  UPDATE: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  DELETE: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  LOGIN: "text-muted-foreground",
};

export function ActionBadge({ action }: { action: AuditAction }) {
  const t = useTranslations("pages.audit.actions");
  return (
    <Badge variant="outline" className={cn(ACTION_STYLES[action])}>
      {t(action)}
    </Badge>
  );
}
