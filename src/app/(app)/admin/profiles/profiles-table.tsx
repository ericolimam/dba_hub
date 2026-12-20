"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ShieldCheckIcon } from "lucide-react";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn } from "@/components/data-table/types";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { Badge } from "@/components/ui/badge";
import { grantedModules } from "@/lib/permissions";
import { can } from "@/lib/session-user";
import { ProfileForm, type Profile } from "./profile-form";

export function ProfilesTable() {
  const t = useTranslations();
  const common = useCommonColumns();
  const user = useCurrentUser();
  const canCreate = can(user, "profiles", "create");
  const canEdit = can(user, "profiles", "edit");
  const canDelete = can(user, "profiles", "delete");
  const [open, setOpen] = useState<Profile | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<Profile>[]>(
    () => [
      {
        id: "name",
        header: t("common.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => (
          <span className="inline-flex items-center gap-2 font-medium">
            {row.name}
            {row.isSystem && <ShieldCheckIcon className="size-4 text-primary" aria-label={t("pages.profiles.fullAccess")} />}
          </span>
        ),
      },
      {
        id: "description",
        header: t("common.description"),
        cell: (row) => <span className="line-clamp-1 text-muted-foreground">{row.description}</span>,
      },
      {
        id: "permissions",
        header: t("pages.profiles.permissions"),
        groupValue: (row) =>
          row.isSystem
            ? t("pages.profiles.fullAccess")
            : t("pages.profiles.moduleCount", { count: grantedModules(row.permissions).length }),
        cell: (row) => {
          if (row.isSystem) return <Badge>{t("pages.profiles.fullAccess")}</Badge>;
          const granted = grantedModules(row.permissions);
          return (
            <Badge variant="secondary" title={granted.map((item) => t(`modules.${item.module}`)).join("\n")}>
              {t("pages.profiles.moduleCount", { count: granted.length })}
            </Badge>
          );
        },
      },
      {
        id: "users",
        header: t("pages.profiles.users"),
        groupValue: (row) => t("pages.profiles.userCount", { count: row.userCount }),
        cell: (row) => t("pages.profiles.userCount", { count: row.userCount }),
      },
      common.status<Profile>(),
      common.createdAt<Profile>(),
      common.createdBy<Profile>(),
    ],
    [t, common],
  );

  return (
    <>
      <DataTable<Profile>
        resource="/profiles"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={[common.statusFilter]}
        createLabel={t("pages.profiles.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <ProfileForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        profile={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
