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
  "applications",
  "databases",
  "infrastructure",
  "users",
  "profiles",
  "audit",
] as const;

export type ModuleKey = (typeof MODULES)[number];

export const ACTIONS = ["view", "create", "edit", "delete"] as const;

export type PermissionAction = (typeof ACTIONS)[number];

/** Módulos só de consulta (ex.: o diagrama de infraestrutura): só existe a permissão "ver". */
export const VIEW_ONLY_MODULES: readonly ModuleKey[] = ["infrastructure"];

export function isViewOnly(module: ModuleKey) {
  return VIEW_ONLY_MODULES.includes(module);
}

/** Ações que fazem sentido no módulo. */
export function actionsOf(module: ModuleKey): readonly PermissionAction[] {
  return isViewOnly(module) ? ["view"] : ACTIONS;
}

/** Permissão na forma "módulo.ação" (ex.: "servers.edit"), usada na sessão e no frontend. */
export type Permission = `${ModuleKey}.${PermissionAction}`;

export interface ModulePermission {
  module: ModuleKey;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/** Linha de profile_permissions tal como vem da base de dados (módulo ainda não validado). */
export type PermissionRow = Omit<ModulePermission, "module"> & { module: string };

export function isModule(value: string): value is ModuleKey {
  return (MODULES as readonly string[]).includes(value);
}

/** Todas as permissões do sistema. */
export const ALL_PERMISSIONS: Permission[] = MODULES.flatMap((module) =>
  actionsOf(module).map((action) => `${module}.${action}` as const),
);

/** Permissão total em todos os módulos (perfil Administrador). */
export function fullAccess(): ModulePermission[] {
  return MODULES.map((module) => {
    const write = !isViewOnly(module);
    return { module, canView: true, canCreate: write, canEdit: write, canDelete: write };
  });
}

/**
 * Matriz completa (uma linha por módulo, pela ordem de MODULES) a partir de linhas soltas.
 * Ignora módulos desconhecidos e repetidos. Incluir, editar ou excluir implicam ver
 * (e não existem nos módulos só de consulta).
 */
export function normalizeMatrix(rows: readonly PermissionRow[]): ModulePermission[] {
  return MODULES.map((module) => {
    const row = rows.find((candidate) => candidate.module === module);
    const write = !isViewOnly(module);
    const canCreate = write && (row?.canCreate ?? false);
    const canEdit = write && (row?.canEdit ?? false);
    const canDelete = write && (row?.canDelete ?? false);
    return { module, canView: (row?.canView ?? false) || canCreate || canEdit || canDelete, canCreate, canEdit, canDelete };
  });
}

/**
 * Converte as linhas de profile_permissions em chaves "módulo.ação".
 * Ignora módulos desconhecidos. Incluir, editar ou excluir implica ver.
 */
export function toPermissionKeys(rows: readonly PermissionRow[]): Permission[] {
  const keys: Permission[] = [];
  for (const module of MODULES) {
    const row = rows.find((candidate) => candidate.module === module);
    if (!row) continue;
    const write = !isViewOnly(module);
    if (row.canView || (write && (row.canCreate || row.canEdit || row.canDelete))) keys.push(`${module}.view`);
    if (!write) continue;
    if (row.canCreate) keys.push(`${module}.create`);
    if (row.canEdit) keys.push(`${module}.edit`);
    if (row.canDelete) keys.push(`${module}.delete`);
  }
  return keys;
}
