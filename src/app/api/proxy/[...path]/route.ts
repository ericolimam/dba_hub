import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { backendUrl } from "@/lib/server/backend";
import { signInternalToken } from "@/lib/server/internal-token";

/**
 * Proxy autenticado: Browser → /api/proxy/* → Fastify.
 * Lê a sessão Auth.js, assina o X-Internal-Token e reencaminha (incluindo multipart e imagens).
 * O browser nunca fala diretamente com o backend.
 */
const FORWARD_REQUEST_HEADERS = ["content-type", "accept", "accept-language", "if-none-match", "if-modified-since"];
const FORWARD_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "cache-control",
  "etag",
  "last-modified",
  "content-disposition",
];

async function handler(request: NextRequest, ctx: RouteContext<"/api/proxy/[...path]">) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: { code: "UNAUTHORIZED", message: "Sessão inválida" } }, { status: 401 });
  }

  const { path } = await ctx.params;
  if (path.some((segment) => segment === "." || segment === "..")) {
    return Response.json({ error: { code: "BAD_REQUEST", message: "Caminho inválido" } }, { status: 400 });
  }

  const target = new URL(backendUrl(`/${path.map(encodeURIComponent).join("/")}`));
  target.search = request.nextUrl.search;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("x-internal-token", signInternalToken(session.user.id));
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) headers.set("x-client-ip", ip);

  const hasBody = !["GET", "HEAD"].includes(request.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // Necessário em Node para enviar um corpo em stream
      ...(hasBody && { duplex: "half" }),
      redirect: "manual",
      cache: "no-store",
    } as RequestInit);
  } catch {
    return Response.json({ error: { code: "NETWORK_ERROR", message: "Backend indisponível" } }, { status: 502 });
  }

  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
