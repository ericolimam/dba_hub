import { describe, expect, it } from "vitest";
import { sanitizeTablePreferences } from "./use-table-preferences";

describe("preferências de uma lista", () => {
  it("aceita só colunas ocultas (texto, sem repetidos) e larguras válidas", () => {
    expect(sanitizeTablePreferences(undefined)).toEqual({ hidden: [], widths: {} });
    expect(sanitizeTablePreferences("lixo")).toEqual({ hidden: [], widths: {} });
    expect(
      sanitizeTablePreferences({ hidden: ["ip", 3, "ip", null, "cpu"], widths: { name: 180.6, bad: "x" }, other: true }),
    ).toEqual({ hidden: ["ip", "cpu"], widths: { name: 181 } });
  });
});
