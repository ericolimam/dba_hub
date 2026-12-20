import type { ApiOperation, JsonSchema, OpenApiDocument } from "../types";

/** Linha da tabela de campos: nome (com caminho para objetos aninhados), tipo, obrigatório e regras. */
export interface FieldRow {
  name: string;
  type: string;
  required: boolean;
  rules: { key: "default" | "min" | "max" | "minLength" | "maxLength" | "pattern"; value: string }[];
}

const json = (value: unknown) => (typeof value === "string" ? `"${value}"` : JSON.stringify(value));

/** Tipo legível: `string (uuid)`, `"asc" | "desc"`, `string | null`, `integer[]`, `JSON`. */
export function typeLabel(schema: JsonSchema | undefined): string {
  if (!schema || Object.keys(schema).length === 0) return "any";
  if (schema.$ref) return "JSON";
  if (schema.enum) return schema.enum.map(json).join(" | ");
  if (schema.anyOf) return [...new Set(schema.anyOf.map(typeLabel))].join(" | ");
  const type = Array.isArray(schema.type) ? schema.type.join(" | ") : (schema.type ?? "any");
  if (type === "array") return `${typeLabel(schema.items)}[]`;
  return schema.format ? `${type} (${schema.format})` : type;
}

/** Regras de validação do esquema (o primeiro não nulo de um anyOf, para `string | null`). */
function rulesOf(schema: JsonSchema): FieldRow["rules"] {
  const target = schema.anyOf?.find((option) => option.type !== "null") ?? schema;
  const rules: FieldRow["rules"] = [];
  const defaultValue = schema.default ?? target.default;
  if (defaultValue !== undefined) rules.push({ key: "default", value: json(defaultValue) });
  if (target.minimum !== undefined) rules.push({ key: "min", value: String(target.minimum) });
  if (target.maximum !== undefined) rules.push({ key: "max", value: String(target.maximum) });
  if (target.minLength !== undefined) rules.push({ key: "minLength", value: String(target.minLength) });
  if (target.maxLength !== undefined) rules.push({ key: "maxLength", value: String(target.maxLength) });
  if (target.pattern !== undefined) rules.push({ key: "pattern", value: target.pattern });
  return rules;
}

/** Campos de um objeto, incluindo os aninhados (`permissions[].module`). */
export function fieldRows(schema: JsonSchema | undefined, prefix = ""): FieldRow[] {
  if (!schema?.properties) return [];
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).flatMap(([name, property]) => {
    const path = `${prefix}${name}`;
    const row: FieldRow = { name: path, type: typeLabel(property), required: required.has(name), rules: rulesOf(property) };
    const nested =
      property.type === "object"
        ? fieldRows(property, `${path}.`)
        : property.type === "array" && property.items?.type === "object"
          ? fieldRows(property.items, `${path}[].`)
          : [];
    return [row, ...nested];
  });
}

export interface OperationEntry extends ApiOperation {
  method: string;
  path: string;
}

/** Operações agrupadas por recurso (tag), pela ordem dos caminhos; métodos em ordem GET, POST, PUT, PATCH, DELETE. */
export function groupOperations(doc: OpenApiDocument): { tag: string; operations: OperationEntry[] }[] {
  const order = ["get", "post", "put", "patch", "delete"];
  const groups = new Map<string, OperationEntry[]>();
  for (const [path, methods] of Object.entries(doc.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const tag = operation.tags[0] ?? "root";
      const list = groups.get(tag) ?? [];
      list.push({ ...operation, method, path });
      groups.set(tag, list);
    }
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, operations]) => ({
      tag,
      operations: operations.sort(
        (a, b) => a.path.localeCompare(b.path) || order.indexOf(a.method) - order.indexOf(b.method),
      ),
    }));
}
