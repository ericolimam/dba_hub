/** Cliente HTTP do browser. Tudo passa pelo proxy autenticado /api/proxy. */

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export interface Paginated<T> {
  data: T[];
  total: number;
}

type QueryValue = string | number | boolean | null | undefined;

export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");

  let res: Response;
  try {
    res = await fetch(`/api/proxy${path}`, { ...init, headers });
  } catch {
    throw new ApiError("NETWORK_ERROR", 0);
  }

  if (res.status === 401) {
    // Sessão expirada ou utilizador desativado: termina a sessão no servidor.
    // Navegação completa de propósito: /logout é um route handler que limpa o cookie de sessão.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/logout?reason=expired";
    throw new ApiError("UNAUTHORIZED", 401);
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; details?: unknown } } | null;
    throw new ApiError(body?.error?.code ?? "UNKNOWN", res.status, body?.error?.details);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  put: <T = void>(path: string, body: unknown) => apiFetch<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  delete: <T = void>(path: string) => apiFetch<T>(path, { method: "DELETE" }),
};

/** URL de uma imagem guardada na base de dados (servida pelo backend via proxy). */
export function imageUrl(imageId: string | null | undefined): string | undefined {
  return imageId ? `/api/proxy/images/${imageId}` : undefined;
}
