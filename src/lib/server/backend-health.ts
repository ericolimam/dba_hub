import "server-only";
import { backendUrl } from "./backend";

export interface BackendHealth {
  reachable: boolean;
  status?: "ok" | "error";
  version?: string;
  database?: "up" | "down";
}

/** Estado do backend (GET /health, rota pública). Só no servidor: o browser nunca chama o Fastify. */
export async function getBackendHealth(): Promise<BackendHealth> {
  try {
    const res = await fetch(backendUrl("/health"), { cache: "no-store", signal: AbortSignal.timeout(3000) });
    const body = (await res.json()) as Omit<BackendHealth, "reachable">;
    return { reachable: true, ...body };
  } catch {
    return { reachable: false };
  }
}
