/** Espelha backend/src/shared/modules.ts */
export const MODULES = [
  "environments",
  "servers",
  "operatingSystems",
  "vendors",
  "dbms",
  "services",
  "databases",
  "users",
  "profiles",
  "audit",
] as const;

export type ModuleKey = (typeof MODULES)[number];
export type PermissionAction = "view" | "create" | "edit" | "delete";
export type Permission = `${ModuleKey}.${PermissionAction}`;

/** Utilizador atual, tal como devolvido pelo backend em /auth/login e /auth/me. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  photoId: string | null;
  profileName: string;
  permissions: Permission[];
}

export function can(user: Pick<CurrentUser, "permissions">, module: ModuleKey, action: PermissionAction = "view") {
  return user.permissions.includes(`${module}.${action}`);
}

/** Iniciais do nome (primeira e última palavra). */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.charAt(0) ?? "";
  const last = words.length > 1 ? (words.at(-1)?.charAt(0) ?? "") : "";
  return `${first}${last}`.toUpperCase() || "?";
}
