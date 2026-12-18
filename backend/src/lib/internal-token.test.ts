import { describe, expect, it } from "vitest";
import { signInternalToken, verifyInternalToken } from "./internal-token.js";

const SECRET = "a-secret-with-at-least-32-characters!!";

describe("internal token", () => {
  it("aceita um token válido", () => {
    const token = signInternalToken({ sub: "user-1" }, SECRET);
    const result = verifyInternalToken(token, SECRET);
    expect(result).toMatchObject({ ok: true, payload: { sub: "user-1" } });
  });

  it("aceita token de serviço (sub = null)", () => {
    const result = verifyInternalToken(signInternalToken({ sub: null }, SECRET), SECRET);
    expect(result).toMatchObject({ ok: true, payload: { sub: null } });
  });

  it("rejeita assinatura com outro segredo", () => {
    const token = signInternalToken({ sub: "user-1" }, "another-secret-with-32-characters!!!!");
    expect(verifyInternalToken(token, SECRET)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
  });

  it("rejeita payload adulterado", () => {
    const [, signature] = signInternalToken({ sub: "user-1" }, SECRET).split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", iat: Math.floor(Date.now() / 1000) })).toString(
      "base64url",
    );
    expect(verifyInternalToken(`${forged}.${signature}`, SECRET)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
  });

  it("rejeita token expirado", () => {
    const now = 1_800_000_000;
    const token = signInternalToken({ sub: "user-1", iat: now - 61 }, SECRET);
    expect(verifyInternalToken(token, SECRET, now)).toEqual({ ok: false, reason: "EXPIRED" });
  });

  it("rejeita token malformado", () => {
    expect(verifyInternalToken("abc", SECRET)).toEqual({ ok: false, reason: "MALFORMED" });
    expect(verifyInternalToken("a.b.c", SECRET)).toEqual({ ok: false, reason: "MALFORMED" });
  });
});
