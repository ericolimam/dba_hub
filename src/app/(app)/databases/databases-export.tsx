"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DatabaseIcon, FileSpreadsheetIcon, LayersIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api, buildQuery } from "@/lib/api-client";
import { buildExportSheet, downloadExcel, type DatabaseExportRow, type ExportKind, type ExportLabels } from "./export-excel";

/**
 * Botão "Exportar para Excel" da lista de bancos de dados: exporta tudo o que corresponde à pesquisa,
 * aos filtros e à ordenação em vigor (não só a página visível), por banco de dados ou por base de dados.
 */
export function DatabasesExport({ query }: { query: Record<string, string | undefined> }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);

  const labels = (): ExportLabels => ({
    module: t("nav.databases"),
    sheet: { databases: t("pages.databases.export.sheetDatabases"), hostedDatabases: t("pages.databases.export.sheetHosted") },
    yes: t("pages.databases.backupYes"),
    no: t("pages.databases.backupNo"),
    active: t("common.active"),
    inactive: t("common.inactive"),
    columns: {
      name: t("pages.databases.name"),
      database: t("pages.databases.export.database"),
      hostedDatabase: t("pages.databases.export.hostedDatabase"),
      server: t("pages.databases.server"),
      ipAddress: t("pages.databases.export.ipAddress"),
      environment: t("pages.databases.environment"),
      dbms: t("pages.databases.dbms"),
      dbmsVersion: t("pages.databases.currentDbmsVersion"),
      operatingSystem: t("pages.databases.currentOperatingSystem"),
      backup: t("pages.databases.backup"),
      replica: t("pages.databases.replica"),
      hostedCount: t("pages.databases.hostedDatabases"),
      services: t("pages.databases.services"),
      applications: t("pages.databases.hosted.applications"),
      notes: t("pages.databases.export.notes"),
      description: t("common.description"),
      status: t("common.status"),
      createdAt: t("common.createdAt"),
      createdBy: t("common.createdBy"),
    },
  });

  async function run(kind: ExportKind) {
    setBusy(true);
    try {
      const { data } = await api.get<{ data: DatabaseExportRow[]; total: number }>(`/databases/export${buildQuery(query)}`);
      const text = labels();
      if (buildExportSheet(kind, data, text).rows.length === 0) {
        toast.info(t("pages.databases.export.empty"));
        return;
      }
      const count = await downloadExcel(kind, data, text);
      toast.success(t("pages.databases.export.done", { count }));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            disabled={busy}
            aria-label={busy ? t("pages.databases.export.exporting") : t("pages.databases.export.button")}
          />
        }
      >
        {busy ? <Loader2Icon className="animate-spin" /> : <FileSpreadsheetIcon />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("pages.databases.export.button")}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => run("databases")} className="items-start">
            <DatabaseIcon className="mt-0.5" />
            <span className="flex flex-col">
              {t("pages.databases.export.byDatabase")}
              <span className="text-xs text-muted-foreground">{t("pages.databases.export.byDatabaseHint")}</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => run("hostedDatabases")} className="items-start">
            <LayersIcon className="mt-0.5" />
            <span className="flex flex-col">
              {t("pages.databases.export.byHosted")}
              <span className="text-xs text-muted-foreground">{t("pages.databases.export.byHostedHint")}</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
