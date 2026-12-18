import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { CurrentUser } from "@/lib/session-user";
import { backendFetch } from "./backend";

/**
 * Utilizador atual com dados frescos do backend (as permissões podem ter mudado desde o login).
 * Se o backend já não aceitar o utilizador (inativo, eliminado), termina a sessão.
 * `cache` evita pedidos repetidos dentro do mesmo render.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const res = await backendFetch("/auth/me", session.user.id);
  if (res.status === 401 || res.status === 403) redirect("/logout?reason=expired");
  if (!res.ok) throw new Error(`Backend respondeu ${res.status} em /auth/me`);

  return ((await res.json()) as { user: CurrentUser }).user;
});
