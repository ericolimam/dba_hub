import { describe, expect, it } from "vitest";
import { buildExportSheet, type DatabaseExportRow, type ExportLabels } from "./export-excel";
import { exportFileName } from "@/lib/pdf-file-name";

const labels: ExportLabels = {
  module: "Bancos de dados",
  sheet: { databases: "Bancos de dados", hostedDatabases: "Bases de dados" },
  yes: "Sim",
  no: "Não",
  active: "Ativo",
  inactive: "Inativo",
  columns: Object.fromEntries(
    [
      "name",
      "database",
      "hostedDatabase",
      "server",
      "ipAddress",
      "environment",
      "dbms",
      "dbmsVersion",
      "operatingSystem",
      "backup",
      "replica",
      "hostedCount",
      "services",
      "applications",
      "notes",
      "description",
      "status",
      "createdAt",
      "createdBy",
    ].map((key) => [key, key]),
  ) as ExportLabels["columns"],
};

function database(name: string, overrides: Partial<DatabaseExportRow> = {}): DatabaseExportRow {
  return {
    id: name,
    name,
    serverId: "s1",
    server: { id: "s1", name: "SRV-01", ipAddress: "10.0.0.1" },
    environment: { id: "e1", name: "Produção", color: "#dc2626" },
    dbmsId: "d1",
    dbms: { id: "d1", name: "SQL Server", logoId: null },
    description: null,
    isBackup: false,
    isReplica: true,
    currentDbmsVersion: "16.0",
    currentOperatingSystem: { id: "o1", name: "Windows Server", version: "2022", logoId: null },
    services: [],
    hostedDatabaseCount: 0,
    hostedDatabases: [],
    active: true,
    createdAt: "2026-12-01T10:00:00.000Z",
    createdBy: { id: "u1", name: "Admin" },
    ...overrides,
  };
}

describe("buildExportSheet", () => {
  const rows = [
    database("ERP", {
      services: [
        { id: "a", name: "Backup" },
        { id: "b", name: "Agent" },
      ],
      hostedDatabases: [
        { id: "h1", name: "Compras", notes: null, applications: [] },
        { id: "h2", name: "Vendas", notes: "Faturação", applications: [{ id: "p", name: "Portal" }, { id: "g", name: "GLPI" }] },
      ],
    }),
    database("CRM", { active: false, currentOperatingSystem: null }),
  ];

  it("lista de bancos de dados: uma linha por banco, com o número de bases", () => {
    const sheet = buildExportSheet("databases", rows, labels);
    expect(sheet.name).toBe("Bancos de dados");
    expect(sheet.columns).toHaveLength(sheet.rows[0]?.length ?? 0);
    expect(sheet.rows.map((row) => row[0])).toEqual(["ERP", "CRM"]);
    expect(sheet.rows[0]).toEqual([
      "ERP",
      "SRV-01",
      "10.0.0.1",
      "Produção",
      "SQL Server",
      "16.0",
      "Windows Server 2022",
      "Não",
      "Sim",
      2,
      "Backup, Agent",
      null,
      "Ativo",
      new Date("2026-12-01T10:00:00.000Z"),
      "Admin",
    ]);
    expect(sheet.rows[1]?.[6]).toBeNull();
    expect(sheet.rows[1]?.[12]).toBe("Inativo");
  });

  it("lista de bases de dados: uma linha por base; bancos sem bases ficam de fora", () => {
    const sheet = buildExportSheet("hostedDatabases", rows, labels);
    expect(sheet.name).toBe("Bases de dados");
    expect(sheet.columns.map((column) => column.header).slice(0, 4)).toEqual(["environment", "hostedDatabase", "database", "dbms"]);
    expect(sheet.rows).toEqual([
      ["Produção", "Compras", "ERP", "SQL Server", "16.0", "SRV-01", "10.0.0.1", null, null, "Não", "Sim"],
      ["Produção", "Vendas", "ERP", "SQL Server", "16.0", "SRV-01", "10.0.0.1", "Portal, GLPI", "Faturação", "Não", "Sim"],
    ]);
  });
});

describe("exportFileName", () => {
  it("sem acentos e com a extensão pedida", () => {
    expect(exportFileName("Bancos de dados", "Bases de dados", "xlsx", new Date(2026, 11, 28))).toBe(
      "bancos-de-dados-bases-de-dados-2026-12-28.xlsx",
    );
  });
});
