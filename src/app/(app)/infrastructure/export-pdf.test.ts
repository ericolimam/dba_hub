import { describe, expect, it } from "vitest";
import { pdfFileName, planBands } from "./export-pdf";

describe("PDF da infraestrutura", () => {
  it("põe ambientes pequenos na mesma faixa, até 3 servidores lado a lado", () => {
    expect(planBands([1, 1])).toEqual([[0, 1]]);
    expect(planBands([1, 1, 1, 1])).toEqual([[0, 1, 2], [3]]);
    expect(planBands([2, 1, 2, 2])).toEqual([[0, 1], [2], [3]]);
    // Um ambiente com mais de 3 servidores ocupa a faixa sozinho
    expect(planBands([1, 5, 1, 1])).toEqual([[0], [1], [2, 3]]);
    expect(planBands([])).toEqual([]);
  });

  it("nome do ficheiro sem acentos nem espaços", () => {
    expect(pdfFileName("Infraestrutura", "Monitorização / BI", new Date(2026, 11, 19))).toBe(
      "infraestrutura-monitorizacao-bi-2026-12-19.pdf",
    );
  });
});
