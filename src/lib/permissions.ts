import { MODULES, isViewOnly, type ModuleKey } from "@/lib/session-user";

/** Uma linha da matriz de permissões de um perfil (espelha backend/src/shared/modules.ts). */
export interface ModulePermission {
  module: ModuleKey;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export const PERMISSION_FLAGS = [
  { key: "canView", action: "view" },
  { key: "canCreate", action: "create" },
  { key: "canEdit", action: "edit" },
  { key: "canDelete", action: "delete" },
] as const;

export type PermissionFlag = (typeof PERMISSION_FLAGS)[number]["key"];

/** Matriz completa (todos os módulos, pela ordem de MODULES), sem permissões em falta. */
export function fullMatrix(rows: readonly ModulePermission[] = []): ModulePermission[] {
  return MODULES.map(
    (module) =>
      rows.find((row) => row.module === module) ?? {
        module,
        canView: false,
        canCreate: false,
        canEdit: false,
        canDelete: false,
      },
  );
}

/**
 * Altera uma permissão mantendo a regra do backend: incluir, editar ou excluir implicam ver,
 * e retirar "ver" retira as restantes.
 */
export function setFlag(row: ModulePermission, flag: PermissionFlag, value: boolean): ModulePermission {
  if (!appliesTo(row.module, flag)) return row;
  if (flag === "canView") {
    return value ? { ...row, canView: true } : { ...row, canView: false, canCreate: false, canEdit: false, canDelete: false };
  }
  return { ...row, [flag]: value, canView: value || row.canView };
}

/** A permissão existe no módulo (os módulos só de consulta só têm "ver"). */
export function appliesTo(module: ModuleKey, flag: PermissionFlag) {
  return flag === "canView" || !isViewOnly(module);
}

/** Módulos com pelo menos uma permissão. */
export function grantedModules(rows: readonly ModulePermission[]) {
  return rows.filter((row) => row.canView || row.canCreate || row.canEdit || row.canDelete);
}
