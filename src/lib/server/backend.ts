import "server-only";
import { signInternalToken } from "./internal-token";

export function backendUrl(path: string): string {
  const base = process.env.BACKEND_URL;
  if (!base) throw new Error("BACKEND_URL não definido");
  return `${base}${path}`;
}

/**
 * fetch para o backend a partir do servidor Next (Server Components, Auth.js, proxy).
 * `userId = null` assina um token de serviço (só aceite no login).
 */
export async function backendFetch(path: string, userId: string | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-internal-token", signInternalToken(userId));
  if (init.body && typeof init.body === "string" && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return fetch(backendUrl(path), { ...init, headers, cache: "no-store" });
}

/** GET autenticado com o utilizador da sessão, para Server Components. Devolve null se falhar. */
export async function backendGet<T>(path: string, userId: string): Promise<T | null> {
  const res = await backendFetch(path, userId);
  return res.ok ? ((await res.json()) as T) : null;
}
