import { NextResponse } from "next/server";
import { auth } from "@/auth";

const PUBLIC_PATHS = ["/login"];

/**
 * Proxy do Next 16 (antigo middleware): redireciona para /login quem não tem sessão.
 * É só a primeira barreira: o layout autenticado e o backend validam de novo.
 */
export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (!request.auth && !isPublic) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (request.auth && isPublic) {
    return NextResponse.redirect(new URL("/", request.url));
  }
});

export const config = {
  // Exclui rotas de API (têm validação própria), /logout, ficheiros estáticos e assets.
  matcher: ["/((?!api|logout|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
