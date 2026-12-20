"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { PERMISSION_FLAGS, appliesTo, setFlag, type ModulePermission, type PermissionFlag } from "@/lib/permissions";

interface Props {
  /** Matriz completa (uma linha por módulo). */
  value: ModulePermission[];
  onChange: (value: ModulePermission[]) => void;
  disabled?: boolean;
}

/** Matriz módulo × ver/incluir/editar/excluir, com "todas" por linha e por coluna. */
export function PermissionMatrix({ value, onChange, disabled }: Props) {
  const t = useTranslations();

  const apply = (predicate: (row: ModulePermission) => boolean, flags: readonly PermissionFlag[], checked: boolean) =>
    onChange(
      value.map((row) =>
        predicate(row) ? flags.reduce((current, flag) => setFlag(current, flag, checked), row) : row,
      ),
    );

  const allFlags = PERMISSION_FLAGS.map((item) => item.key);
  const state = (rows: ModulePermission[], flags: readonly PermissionFlag[]) => {
    // Só as permissões que existem no módulo (as dos módulos só de consulta ficam de fora)
    const cells = rows.flatMap((row) => flags.filter((flag) => appliesTo(row.module, flag)).map((flag) => row[flag]));
    const count = cells.filter(Boolean).length;
    return { checked: cells.length > 0 && count === cells.length, indeterminate: count > 0 && count < cells.length };
  };

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="border-b">
            <th className="px-3 py-2 text-left font-medium">{t("permissions.module")}</th>
            {PERMISSION_FLAGS.map(({ key, action }) => {
              const column = state(value, [key]);
              return (
                <th key={key} className="w-16 px-1 py-2 text-center font-medium">
                  <label className="flex cursor-pointer flex-col items-center gap-1.5">
                    <span className="text-xs">{t(`permissions.${action}`)}</span>
                    <Checkbox
                      checked={column.checked}
                      indeterminate={column.indeterminate}
                      onCheckedChange={(checked) => apply(() => true, [key], checked)}
                      disabled={disabled}
                      aria-label={t("permissions.toggleAction", { action: t(`permissions.${action}`) })}
                    />
                  </label>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y">
          {value.map((row) => {
            const all = state([row], allFlags);
            const moduleName = t(`modules.${row.module}`);
            return (
              <tr key={row.module} className="hover:bg-muted/30">
                <td className="px-3 py-1.5">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <Checkbox
                      checked={all.checked}
                      indeterminate={all.indeterminate}
                      onCheckedChange={(checked) => apply((candidate) => candidate.module === row.module, allFlags, checked)}
                      disabled={disabled}
                      aria-label={t("permissions.toggleModule", { module: moduleName })}
                    />
                    {moduleName}
                  </label>
                </td>
                {PERMISSION_FLAGS.map(({ key, action }) => (
                  <td key={key} className="px-1 py-1.5 text-center">
                    {!appliesTo(row.module, key) ? (
                      <span className="text-muted-foreground" title={t("permissions.notApplicable")}>
                        <span aria-hidden>–</span>
                        <span className="sr-only">{t("permissions.notApplicable")}</span>
                      </span>
                    ) : (
                    <Checkbox
                      id={`perm-${row.module}-${action}`}
                      checked={row[key]}
                      onCheckedChange={(checked) => apply((candidate) => candidate.module === row.module, [key], checked)}
                      disabled={disabled}
                      aria-label={`${moduleName}: ${t(`permissions.${action}`)}`}
                    />
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
