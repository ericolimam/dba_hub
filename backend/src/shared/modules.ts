/**
 * Módulos do sistema sujeitos a permissões (perfis de acesso) e a auditoria.
 * A chave é guardada em profile_permissions.module e audit_logs.module.
 * Espelhado no frontend em src/lib/permissions.ts.
 */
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

export const ACTIONS = ["view", "create", "edit", "delete"] as const;

export type PermissionAction = (typeof ACTIONS)[number];

/** Permissão na forma "módulo.ação" (ex.: "servers.edit"), usada na sessão e no frontend. */
export type Permission = `${ModuleKey}.${PermissionAction}`;

export interface ModulePermission {
  module: ModuleKey;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export function isModule(value: string): value is ModuleKey {
  return (MODULES as readonly string[]).includes(value);
}

/** Todas as permissões do sistema. */
export const ALL_PERMISSIONS: Permission[] = MODULES.flatMap((module) =>
  ACTIONS.map((action) => `${module}.${action}` as const),
);

/** Permissão total em todos os módulos (perfil Administrador). */
export function fullAccess(): ModulePermission[] {
  return MODULES.map((module) => ({ module, canView: true, canCreate: true, canEdit: true, canDelete: true }));
}

/**
 * Converte as linhas de profile_permissions em chaves "módulo.ação".
 * Ignora módulos desconhecidos. Incluir, editar ou excluir implica ver.
 */
export function toPermissionKeys(rows: readonly { module: string; canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean }[]): Permission[] {
  const keys: Permission[] = [];
  for (const module of MODULES) {
    const row = rows.find((candidate) => candidate.module === module);
    if (!row) continue;
    if (row.canView || row.canCreate || row.canEdit || row.canDelete) keys.push(`${module}.view`);
    if (row.canCreate) keys.push(`${module}.create`);
    if (row.canEdit) keys.push(`${module}.edit`);
    if (row.canDelete) keys.push(`${module}.delete`);
  }
  return keys;
}
