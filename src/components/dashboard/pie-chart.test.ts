import { describe, expect, it } from "vitest";
import { toSlices } from "./pie-chart";

const item = (key: string, value: number) => ({ key, name: key, label: key, value, color: "#000000" });

describe("gráfico de pizza", () => {
  it("fatias proporcionais a partir do topo, sem valores a zero", () => {
    const slices = toSlices([item("a", 2), item("zero", 0), item("b", 1), item("c", 1)], 4);
    expect(slices.map((slice) => [slice.item.key, slice.start, slice.end])).toEqual([
      ["a", 0, 180],
      ["b", 180, 270],
      ["c", 270, 360],
    ]);
    expect(slices[0]?.middle).toBe(90);
    expect(toSlices([item("a", 0)], 0)).toEqual([]);
  });
});
