import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * X-Internal-Token: assinado pelo Next.js (proxy, Server Components e Auth.js) e verificado pelo Fastify.
 * Formato: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payloadB64, secret))
 *
 * - `sub` = id do utilizador autenticado; `null` em chamadas de serviço (ex.: o próprio login).
 * - `iat` = segundos epoch. O token expira ao fim de MAX_AGE_SECONDS.
 *
 * A mesma função de assinatura existe no frontend (src/lib/internal-token.ts).
 */
export interface InternalTokenPayload {
  sub: string | null;
  iat: number;
}

export const INTERNAL_TOKEN_HEADER = "x-internal-token";
const MAX_AGE_SECONDS = 60;
const CLOCK_SKEW_SECONDS = 5;

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function signInternalToken(payload: { sub: string | null; iat?: number }, secret: string): string {
  const full: InternalTokenPayload = { sub: payload.sub, iat: payload.iat ?? Math.floor(Date.now() / 1000) };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export type VerifyResult =
  | { ok: true; payload: InternalTokenPayload }
  | { ok: false; reason: "MALFORMED" | "BAD_SIGNATURE" | "EXPIRED" };

export function verifyInternalToken(token: string, secret: string, nowSeconds = Date.now() / 1000): VerifyResult {
  const [body, signature, ...rest] = token.split(".");
  if (!body || !signature || rest.length > 0) return { ok: false, reason: "MALFORMED" };

  const expected = Buffer.from(sign(body, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { ok: false, reason: "BAD_SIGNATURE" };
  }

  let payload: InternalTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as InternalTokenPayload;
  } catch {
    return { ok: false, reason: "MALFORMED" };
  }
  if (typeof payload.iat !== "number" || (payload.sub !== null && typeof payload.sub !== "string")) {
    return { ok: false, reason: "MALFORMED" };
  }

  const age = nowSeconds - payload.iat;
  if (age > MAX_AGE_SECONDS || age < -CLOCK_SKEW_SECONDS) return { ok: false, reason: "EXPIRED" };

  return { ok: true, payload };
}
