import { exportFileName } from "@/lib/pdf-file-name";
import type { Database } from "./database-form";

type Ref = { id: string; name: string };

/** Base de dados de um banco de dados, tal como `GET /databases/export` a devolve. */
export interface ExportHostedDatabase {
  id: string;
  name: string;
  notes: string | null;
  applications: Ref[];
}

/** Banco de dados exportado, com as suas bases de dados. */
export interface DatabaseExportRow extends Database {
  hostedDatabases: ExportHostedDatabase[];
}

/** Lista de bancos de dados (uma linha por banco) ou de bases de dados (uma linha por base de cada servidor). */
export type ExportKind = "databases" | "hostedDatabases";

/** Textos traduzidos usados no ficheiro. */
export interface ExportLabels {
  module: string;
  sheet: Record<ExportKind, string>;
  yes: string;
  no: string;
  active: string;
  inactive: string;
  columns: {
    name: string;
    database: string;
    hostedDatabase: string;
    server: string;
    ipAddress: string;
    environment: string;
    dbms: string;
    dbmsVersion: string;
    operatingSystem: string;
    backup: string;
    replica: string;
    hostedCount: string;
    services: string;
    applications: string;
    notes: string;
    description: string;
    status: string;
    createdAt: string;
    createdBy: string;
  };
}

type Cell = string | number | Date | null;

export interface ExportColumn {
  header: string;
  /** Largura aproximada em caracteres. */
  width: number;
  /** Formato de número do Excel (datas). */
  format?: string;
}

export interface ExportSheet {
  name: string;
  columns: ExportColumn[];
  rows: Cell[][];
}

const DATE_FORMAT = "dd/mm/yyyy hh:mm";
const names = (refs: Ref[]) => refs.map((ref) => ref.name).join(", ");
const operatingSystem = (row: Database) =>
  row.currentOperatingSystem ? `${row.currentOperatingSystem.name} ${row.currentOperatingSystem.version}` : null;

/**
 * Colunas e linhas da folha, pela ordem em que o backend devolve os bancos de dados (a mesma da lista).
 * Na lista de bases de dados, cada base é uma linha com os dados do banco e do servidor onde está;
 * um banco de dados sem bases não aparece.
 */
export function buildExportSheet(kind: ExportKind, rows: DatabaseExportRow[], labels: ExportLabels): ExportSheet {
  const c = labels.columns;
  const yesNo = (value: boolean) => (value ? labels.yes : labels.no);

  if (kind === "databases") {
    return {
      name: labels.sheet.databases,
      columns: [
        { header: c.name, width: 28 },
        { header: c.server, width: 24 },
        { header: c.ipAddress, width: 16 },
        { header: c.environment, width: 16 },
        { header: c.dbms, width: 18 },
        { header: c.dbmsVersion, width: 18 },
        { header: c.operatingSystem, width: 26 },
        { header: c.backup, width: 10 },
        { header: c.replica, width: 10 },
        { header: c.hostedCount, width: 14 },
        { header: c.services, width: 30 },
        { header: c.description, width: 40 },
        { header: c.status, width: 10 },
        { header: c.createdAt, width: 18, format: DATE_FORMAT },
        { header: c.createdBy, width: 22 },
      ],
      rows: rows.map((row) => [
        row.name,
        row.server.name,
        row.server.ipAddress,
        row.environment.name,
        row.dbms.name,
        row.currentDbmsVersion,
        operatingSystem(row),
        yesNo(row.isBackup),
        yesNo(row.isReplica),
        row.hostedDatabases.length,
        names(row.services) || null,
        row.description,
        row.active ? labels.active : labels.inactive,
        new Date(row.createdAt),
        row.createdBy?.name ?? null,
      ]),
    };
  }

  return {
    name: labels.sheet.hostedDatabases,
    columns: [
      { header: c.environment, width: 16 },
      { header: c.hostedDatabase, width: 28 },
      { header: c.database, width: 28 },
      { header: c.dbms, width: 18 },
      { header: c.dbmsVersion, width: 18 },
      { header: c.server, width: 24 },
      { header: c.ipAddress, width: 16 },
      { header: c.applications, width: 30 },
      { header: c.notes, width: 40 },
      { header: c.backup, width: 10 },
      { header: c.replica, width: 10 },
    ],
    rows: rows.flatMap((row) =>
      row.hostedDatabases.map((hosted) => [
        row.environment.name,
        hosted.name,
        row.name,
        row.dbms.name,
        row.currentDbmsVersion,
        row.server.name,
        row.server.ipAddress,
        names(hosted.applications) || null,
        hosted.notes,
        yesNo(row.isBackup),
        yesNo(row.isReplica),
      ]),
    ),
  };
}

/** Gera o ficheiro .xlsx (cabeçalho fixo, filtros automáticos) e descarrega-o. Devolve o número de linhas. */
export async function downloadExcel(kind: ExportKind, rows: DatabaseExportRow[], labels: ExportLabels) {
  const sheet = buildExportSheet(kind, rows, labels);
  // Carregada só quando o utilizador exporta (a biblioteca é grande)
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet(sheet.name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  worksheet.columns = sheet.columns.map((column) => ({
    header: column.header,
    width: column.width,
    style: { font: { name: "Arial", size: 10 }, ...(column.format && { numFmt: column.format }) },
  }));
  worksheet.addRows(sheet.rows);

  const header = worksheet.getRow(1);
  header.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
  header.alignment = { vertical: "middle" };
  header.height = 20;
  worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columns.length } };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(labels.module, sheet.name, "xlsx");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return sheet.rows.length;
}
