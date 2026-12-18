import "server-only";
import { createHmac } from "node:crypto";

/**
 * Assina o X-Internal-Token no formato esperado pelo backend
 * (ver backend/src/lib/internal-token.ts): base64url(JSON{sub, iat}).base64url(HMAC-SHA256).
 * `sub = null` é um token de serviço (aceite apenas no /auth/login).
 */
export function signInternalToken(sub: string | null): string {
  const secret = process.env.INTERNAL_TOKEN_SECRET;
  if (!secret) throw new Error("INTERNAL_TOKEN_SECRET não definido");
  const body = Buffer.from(JSON.stringify({ sub, iat: Math.floor(Date.now() / 1000) })).toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}
