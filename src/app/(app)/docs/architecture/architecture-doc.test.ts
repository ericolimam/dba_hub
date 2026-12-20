import { describe, expect, it } from "vitest";
import type { ArchitectureFacts } from "../types";
import { buildArchitectureDocument, cleanVersion, type Translate } from "./architecture-doc";
import { pdfSafe } from "./export-pdf";

const t: Translate = Object.assign(
  (key: string, values?: Record<string, string | number>) => (values ? `${key}(${JSON.stringify(values)})` : key),
  { has: (key: string) => key !== "docs.architecture.data.models.Extra" },
);

const facts: ArchitectureFacts = {
  backend: {
    name: "dba-hub-backend",
    version: "0.1.0",
    node: "v24.0.0",
    dependencies: { fastify: "^5.12.9", "@prisma/client": "^6.19.3" },
    devDependencies: { vitest: "^5.1.2" },
  },
  models: [
    {
      name: "Database",
      table: "databases",
      documentation: "Banco de dados",
      fields: [
        { name: "id", column: "id", type: "String", kind: "scalar", list: false, required: true, id: true, unique: false, hasDefault: true },
        { name: "server", column: "server", type: "Server", kind: "object", list: false, required: true, id: false, unique: false, hasDefault: false },
        { name: "isBackup", column: "is_backup", type: "Boolean", kind: "scalar", list: false, required: true, id: false, unique: false, hasDefault: true },
      ],
    },
    { name: "Extra", table: "extras", documentation: "Comentário do esquema", fields: [] },
  ],
  enums: [{ name: "InfraType", values: ["CLOUD", "ON_PREM"] }],
  modules: [{ key: "infrastructure", actions: ["view"] }],
  routes: 86,
};

describe("documento da arquitetura", () => {
  const doc = buildArchitectureDocument(t, facts, {
    name: "dba-hub",
    version: "0.1.0",
    dependencies: { next: "16.5.1", react: "19.3.1" },
    devDependencies: { vitest: "^5.1.2" },
  });
  const section = (id: string) => doc.sections.find((item) => item.id === id)!;

  it("versões lidas dos package.json, sem o prefixo do intervalo", () => {
    expect(cleanVersion("^5.12.9")).toBe("5.12.9");
    expect(cleanVersion(undefined)).toBe("—");
    const flow = section("overview").blocks.find((block) => block.type === "flow");
    expect(flow && flow.type === "flow" && flow.steps.map((step) => step.title)).toEqual([
      "docs.architecture.overview.flow.browser",
      "Next.js 16.5.1",
      "Fastify 5.12.9",
      "PostgreSQL 16",
    ]);
  });

  it("tabelas do modelo de dados: colunas sem relações; descrição traduzida ou do esquema", () => {
    const table = section("data").blocks[1]!;
    expect(table.type === "table" && table.rows).toEqual([
      ["databases", "docs.architecture.data.models.Database", "id, is_backup"],
      ["extras", "Comentário do esquema", ""],
    ]);
  });

  it("dependências de produção e de desenvolvimento das duas partes", () => {
    const tables = section("dependencies").blocks.filter((block) => block.type === "table");
    expect(tables.map((block) => block.type === "table" && block.rows.map((row) => row[0]))).toEqual([
      ["next", "react", "vitest"],
      ["fastify", "@prisma/client", "vitest"],
    ]);
  });

  it("no PDF, os traços da árvore passam a ASCII", () => {
    expect(pdfSafe("├─ src/\n│  └─ lib/")).toBe("|- src/\n|  `- lib/");
  });
});
