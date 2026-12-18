import type { NextRequest } from "next/server";
import { signOut } from "@/auth";

/** Termina a sessão quando o backend deixou de aceitar o utilizador (ver getCurrentUser e apiFetch). */
export async function GET(request: NextRequest) {
  const expired = request.nextUrl.searchParams.get("reason") === "expired";
  await signOut({ redirectTo: expired ? "/login?expired=1" : "/login" });
}
