import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password (scrypt)", () => {
  it("valida a password correta e rejeita a errada", async () => {
    const hash = await hashPassword("segredo-123");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("segredo-123", hash)).toBe(true);
    expect(await verifyPassword("segredo-124", hash)).toBe(false);
  });

  it("gera hashes diferentes para a mesma password (salt)", async () => {
    expect(await hashPassword("x")).not.toBe(await hashPassword("x"));
  });

  it("rejeita hash em formato desconhecido", async () => {
    expect(await verifyPassword("x", "bcrypt$abc")).toBe(false);
  });
});
