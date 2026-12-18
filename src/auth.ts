import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { backendFetch } from "@/lib/server/backend";
import type { CurrentUser } from "@/lib/session-user";

class InactiveUserError extends CredentialsSignin {
  code = "USER_INACTIVE";
}

class TooManyAttemptsError extends CredentialsSignin {
  code = "TOO_MANY_ATTEMPTS";
}

/** IP do browser (primeiro do X-Forwarded-For), para o limite de tentativas no backend. */
function clientIp(request: Request | undefined) {
  const forwarded = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request?.headers.get("x-real-ip") || "";
}

const credentialsSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

/**
 * Auth.js v5 com sessão JWT (cookie HttpOnly authjs.session-token).
 * O Fastify valida as credenciais (scrypt). O JWT guarda apenas a identidade; nome e permissões
 * atualizados vêm do backend em cada página (/auth/me).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  trustHost: true,
  logger: {
    // Password errada é um caso normal, não um erro do servidor
    error(error) {
      if (error.name === "CredentialsSignin" || error instanceof CredentialsSignin) return;
      console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: async (raw, request) => {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const res = await backendFetch("/auth/login", null, {
          method: "POST",
          body: JSON.stringify(parsed.data),
          headers: { "x-client-ip": clientIp(request) },
        });
        if (res.status === 401) return null;
        if (res.status === 403) throw new InactiveUserError();
        if (res.status === 429) throw new TooManyAttemptsError();
        if (!res.ok) throw new Error(`Backend respondeu ${res.status} no login`);

        const { user } = (await res.json()) as { user: CurrentUser };
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.uid = user.id!;
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid;
      return session;
    },
  },
});
