"use client";

import { createContext, useContext } from "react";
import type { CurrentUser } from "@/lib/session-user";

const CurrentUserContext = createContext<CurrentUser | null>(null);

/** Disponibiliza aos Client Components o utilizador carregado no layout (servidor). */
export function CurrentUserProvider({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return <CurrentUserContext.Provider value={user}>{children}</CurrentUserContext.Provider>;
}

export function useCurrentUser(): CurrentUser {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser deve ser usado dentro de CurrentUserProvider");
  return user;
}
