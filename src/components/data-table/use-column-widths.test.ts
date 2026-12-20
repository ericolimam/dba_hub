import { describe, expect, it } from "vitest";
import { clampWidth, MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH, parseColumnWidths } from "./use-column-widths";

describe("larguras das colunas", () => {
  it("lê apenas larguras válidas", () => {
    expect(parseColumnWidths(null)).toEqual({});
    expect(parseColumnWidths("não é json")).toEqual({});
    expect(parseColumnWidths("[1,2]")).toEqual({});
    expect(parseColumnWidths('{"name":180.4,"ip":"x","zero":0,"cpu":40,"big":99999}')).toEqual({
      name: 180,
      cpu: 40,
      big: MAX_COLUMN_WIDTH,
    });
  });

  it("aplica o mínimo, exceto a colunas que já eram mais estreitas", () => {
    expect(clampWidth(10)).toBe(MIN_COLUMN_WIDTH);
    expect(clampWidth(10, 40)).toBe(40);
    expect(clampWidth(5000)).toBe(MAX_COLUMN_WIDTH);
  });
});
