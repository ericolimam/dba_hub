import { describe, expect, it } from "vitest";
import { diff, snapshot } from "./audit.service.js";

describe("auditoria: snapshot e diff", () => {
  it("remove campos sensíveis e converte datas para ISO", () => {
    const value = snapshot({
      id: "1",
      name: "Ana",
      passwordHash: "scrypt$...",
      createdAt: new Date("2026-12-18T10:00:00Z"),
      updatedAt: new Date(),
    });
    expect(value).toEqual({ id: "1", name: "Ana", createdAt: "2026-12-18T10:00:00.000Z" });
  });

  it("guarda só os campos alterados", () => {
    expect(diff({ id: "1", name: "A", active: true }, { id: "1", name: "B", active: true })).toEqual({
      before: { name: "A" },
      after: { name: "B" },
    });
  });
});
