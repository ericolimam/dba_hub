import { describe, expect, it } from "vitest";
import { groupRows, pageRange } from "./group-rows";

describe("groupRows", () => {
  it("agrupa preservando a ordem de primeira ocorrência", () => {
    const rows = [
      { name: "a", status: "Ativo" },
      { name: "b", status: "Inativo" },
      { name: "c", status: "Ativo" },
    ];
    expect(groupRows(rows, (row) => row.status)).toEqual([
      { key: "Ativo", rows: [rows[0], rows[2]] },
      { key: "Inativo", rows: [rows[1]] },
    ]);
  });
});

describe("pageRange", () => {
  it("calcula o intervalo exibido", () => {
    expect(pageRange(0, 20, 45)).toEqual({ from: 1, to: 20 });
    expect(pageRange(2, 20, 45)).toEqual({ from: 41, to: 45 });
    expect(pageRange(0, 20, 0)).toEqual({ from: 0, to: 0 });
  });
});
