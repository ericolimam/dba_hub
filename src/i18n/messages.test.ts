import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";
import pt from "../../messages/pt.json";
import en from "../../messages/en.json";
import es from "../../messages/es.json";

type Messages = Record<string, unknown>;

function entries(obj: Messages, prefix = ""): [string, string][] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === "object"
      ? entries(value as Messages, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(value)] as [string, string]],
  );
}

/** Argumentos ICU de uma mensagem ({name}, {count, plural, ...}), incluindo os de dentro dos plurais. */
function argumentsOf(message: string) {
  const names = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const element of elements) {
      if ("value" in element && typeof element.value === "string" && element.type !== 0) names.add(element.value);
      if ("options" in element) for (const option of Object.values(element.options)) walk(option.value);
      if ("children" in element) walk(element.children);
    }
  };
  walk(parse(message));
  return [...names].sort();
}

const reference = new Map(entries(pt));
const locales: [string, Messages][] = [
  ["en", en],
  ["es", es],
];

describe("traduções", () => {
  it.each(locales)("%s tem exatamente as mesmas chaves que pt", (_locale, messages) => {
    expect(entries(messages).map(([key]) => key).sort()).toEqual([...reference.keys()].sort());
  });

  it.each(locales)("%s usa os mesmos argumentos ({...}) que pt", (_locale, messages) => {
    const different = entries(messages)
      .filter(([key, value]) => argumentsOf(value).join() !== argumentsOf(reference.get(key) ?? "").join())
      .map(([key]) => key);
    expect(different).toEqual([]);
  });

  it.each([["pt", pt], ...locales] as [string, Messages][])("%s não tem mensagens vazias", (_locale, messages) => {
    expect(entries(messages).filter(([, value]) => value.trim() === "").map(([key]) => key)).toEqual([]);
  });

  it("todos os códigos de erro do backend têm tradução", () => {
    const root = fileURLToPath(new URL("../../backend/src", import.meta.url));
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) files.push(full);
      }
    };
    walk(root);

    const codes = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      // Errors.notFound("SERVER_NOT_FOUND"), Errors.conflict("X", ...), new AppError("X", 409), code: "X"
      for (const match of source.matchAll(/(?:Errors\.\w+|new AppError)\(\s*"([A-Z][A-Z0-9_]+)"/g)) codes.add(match[1]!);
      for (const match of source.matchAll(/code: "([A-Z][A-Z0-9_]+)"/g)) codes.add(match[1]!);
    }
    expect(codes.size).toBeGreaterThan(5);

    // Erros do protocolo interno (o servidor Next trata-os; não chegam ao utilizador).
    const internal = new Set(["INTERNAL_TOKEN_MISSING", "INTERNAL_TOKEN_INVALID", "SESSION_REQUIRED", "ROUTE_NOT_FOUND"]);
    const errors = pt.errors as Record<string, string>;
    expect([...codes].filter((code) => !internal.has(code) && !(code in errors)).sort()).toEqual([]);
  });
});
