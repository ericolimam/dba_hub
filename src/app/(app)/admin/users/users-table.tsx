"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useCommonColumns } from "@/components/data-table/common-columns";
import { DataTable } from "@/components/data-table/data-table";
import type { DataTableColumn, DataTableFilter } from "@/components/data-table/types";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { UserAvatar } from "@/components/user-avatar";
import { useOptions } from "@/hooks/use-options";
import { can } from "@/lib/session-user";
import { UserForm, type User } from "./user-form";

export function UsersTable() {
  const t = useTranslations();
  const format = useFormatter();
  const common = useCommonColumns();
  const current = useCurrentUser();
  const canCreate = can(current, "users", "create");
  const canEdit = can(current, "users", "edit");
  const canDelete = can(current, "users", "delete");
  const profiles = useOptions("/profiles");
  const [open, setOpen] = useState<User | null | undefined>(undefined);
  const [readOnly, setReadOnly] = useState(false);

  const columns = useMemo<DataTableColumn<User>[]>(
    () => [
      {
        id: "name",
        header: t("pages.users.name"),
        sortKey: "name",
        hideable: false,
        cell: (row) => (
          <span className="inline-flex items-center gap-2 font-medium">
            <UserAvatar user={row} size="sm" />
            {row.name}
          </span>
        ),
      },
      { id: "email", header: t("pages.users.email"), sortKey: "email", cell: (row) => row.email },
      {
        id: "profile",
        header: t("pages.users.profile"),
        groupValue: (row) => row.profile.name,
        cell: (row) => row.profile.name,
      },
      {
        id: "phone",
        header: t("pages.users.phone"),
        cell: (row) => row.phone,
      },
      {
        id: "lastLoginAt",
        header: t("pages.users.lastLogin"),
        sortKey: "lastLoginAt",
        className: "whitespace-nowrap",
        cell: (row) =>
          row.lastLoginAt ? (
            format.dateTime(new Date(row.lastLoginAt), { dateStyle: "short", timeStyle: "short" })
          ) : (
            <span className="text-muted-foreground">{t("common.never")}</span>
          ),
      },
      common.status<User>(),
      common.createdAt<User>(),
      common.createdBy<User>(),
    ],
    [t, format, common],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      common.statusFilter,
      {
        id: "profileId",
        label: t("pages.users.profile"),
        options: (profiles.data ?? []).map((profile) => ({ value: profile.id, label: profile.name })),
      },
    ],
    [common, profiles.data, t],
  );

  return (
    <>
      <DataTable<User>
        resource="/users"
        columns={columns}
        titleOf={(row) => row.name}
        defaultSort={{ key: "name", order: "asc" }}
        filters={filters}
        createLabel={t("pages.users.new")}
        onCreate={canCreate ? () => (setReadOnly(false), setOpen(null)) : undefined}
        onEdit={(row) => (setReadOnly(!canEdit), setOpen(row))}
        readOnly={!canEdit}
        canDelete={canDelete}
      />
      <UserForm
        key={open === undefined ? "closed" : (open?.id ?? "new")}
        user={open}
        readOnly={readOnly}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}
