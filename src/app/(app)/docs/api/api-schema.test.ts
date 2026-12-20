import { describe, expect, it } from "vitest";
import type { OpenApiDocument } from "../types";
import { fieldRows, groupOperations, typeLabel } from "./api-schema";

describe("typeLabel", () => {
  it("formatos, enumerações, nulos, listas e referências", () => {
    expect(typeLabel({ type: "string", format: "uuid" })).toBe("string (uuid)");
    expect(typeLabel({ type: "string", enum: ["asc", "desc"] })).toBe('"asc" | "desc"');
    expect(typeLabel({ anyOf: [{ type: "string" }, { type: "null" }] })).toBe("string | null");
    expect(typeLabel({ type: "array", items: { type: "integer" } })).toBe("integer[]");
    expect(typeLabel({ $ref: "#/$defs/__schema0" })).toBe("JSON");
    expect(typeLabel({})).toBe("any");
  });
});

describe("fieldRows", () => {
  it("campos obrigatórios, regras (também dentro de anyOf) e objetos aninhados", () => {
    const rows = fieldRows({
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", minLength: 1, maxLength: 100 },
        phone: { anyOf: [{ type: "string", maxLength: 30 }, { type: "null" }] },
        active: { type: "boolean", default: true },
        permissions: {
          type: "array",
          items: { type: "object", required: ["module"], properties: { module: { type: "string" } } },
        },
      },
    });
    expect(rows.map((row) => [row.name, row.type, row.required])).toEqual([
      ["name", "string", true],
      ["phone", "string | null", false],
      ["active", "boolean", false],
      ["permissions", "object[]", false],
      ["permissions[].module", "string", true],
    ]);
    expect(rows[0]!.rules).toEqual([
      { key: "minLength", value: "1" },
      { key: "maxLength", value: "100" },
    ]);
    expect(rows[1]!.rules).toEqual([{ key: "maxLength", value: "30" }]);
    expect(rows[2]!.rules).toEqual([{ key: "default", value: "true" }]);
  });
});

describe("groupOperations", () => {
  it("agrupa por recurso e ordena por caminho e método", () => {
    const op = (operationId: string, tag: string) => ({
      operationId,
      tags: [tag],
      parameters: [],
      security: [],
      responses: {},
      "x-permissions": [],
      "x-service-token": false,
    });
    const doc = {
      openapi: "3.1.0",
      info: { title: "", version: "", description: "" },
      servers: [],
      tags: [],
      paths: {
        "/vendors": { post: op("vendors.post", "vendors"), get: op("vendors.get", "vendors") },
        "/audit": { get: op("audit.get", "audit") },
        "/vendors/{id}": { delete: op("vendors.deleteOne", "vendors"), patch: op("vendors.patchOne", "vendors") },
      },
    } satisfies OpenApiDocument;
    const groups = groupOperations(doc);
    expect(groups.map((group) => group.tag)).toEqual(["audit", "vendors"]);
    expect(groups[1]!.operations.map((operation) => operation.operationId)).toEqual([
      "vendors.get",
      "vendors.post",
      "vendors.patchOne",
      "vendors.deleteOne",
    ]);
  });
});
