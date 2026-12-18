"use client";

import { Fragment, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns3Icon,
  EyeIcon,
  LayersIcon,
  LayoutGridIcon,
  ListIcon,
  PanelRightIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SquarePenIcon,
  Trash2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useErrorMessage } from "@/hooks/use-error-message";
import { api, buildQuery, type Paginated } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { groupRows, pageRange } from "./group-rows";
import type { DataTableColumn, DataTableFilter, SortState, ViewMode } from "./types";

const PAGE_SIZES = [10, 20, 50, 100];
/** Referência estável enquanto não há dados (evita recalcular agrupamentos a cada render). */
const NO_ROWS: never[] = [];

interface DataTableProps<T extends { id: string }> {
  /** Endpoint do backend (ex.: "/job-roles"); também é a chave de cache. */
  resource: string;
  columns: DataTableColumn<T>[];
  /** Texto principal de cada registo (cartões, painel lateral, confirmação de eliminação). */
  titleOf: (row: T) => string;
  filters?: DataTableFilter[];
  defaultSort?: SortState;
  onCreate?: () => void;
  /** Abre o registo (para editar, ou só para consultar se `readOnly`). */
  onEdit?: (row: T) => void;
  /** O utilizador só pode consultar: o botão da linha passa a "Ver" (olho) em vez de "Editar". */
  readOnly?: boolean;
  /** Mostra o botão eliminar; o DataTable trata da confirmação e do DELETE. */
  canDelete?: boolean;
  /** Se definido, o botão editar só aparece nas linhas para as quais devolve true. */
  canEditRow?: (row: T) => boolean;
  createLabel?: string;
  /** Parâmetros fixos enviados ao backend (ex.: filtros externos); ao mudarem, volta à primeira página. */
  params?: Record<string, string | undefined>;
}

/**
 * Lista genérica com paginação, ordenação, pesquisa e filtros no servidor (GET resource?limit&offset&q&sort&order...),
 * agrupamento da página atual, escolha de colunas e três vistas: lista, cartões e painel lateral.
 */
export function DataTable<T extends { id: string }>({
  resource,
  columns,
  titleOf,
  filters = [],
  defaultSort,
  onCreate,
  onEdit,
  readOnly = false,
  canDelete = false,
  canEditRow,
  createLabel,
  params: externalParams,
}: DataTableProps<T>) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const q = useDebouncedValue(searchInput.trim());
  // A página fica associada à pesquisa e aos parâmetros externos: quando mudam, volta à primeira página.
  const pageKey = JSON.stringify([q, externalParams ?? {}]);
  const [pageState, setPageState] = useState({ key: pageKey, page: 0 });
  const page = pageState.key === pageKey ? pageState.page : 0;
  const setPage = (value: number) => setPageState({ key: pageKey, page: value });

  const [pageSize, setPageSize] = useState(20);
  const [sort, setSort] = useState<SortState | undefined>(defaultSort);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [view, setView] = useState<ViewMode>("list");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<T | null>(null);

  const params = {
    limit: pageSize,
    offset: page * pageSize,
    q: q || undefined,
    sort: sort?.key,
    order: sort?.order,
    ...externalParams,
    ...filterValues,
  };

  const query = useQuery({
    queryKey: [resource, params],
    queryFn: () => api.get<Paginated<T>>(`${resource}${buildQuery(params)}`),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: (row: T) => api.delete(`${resource}/${row.id}`),
    onSuccess: () => {
      toast.success(t("common.deleted"));
      setToDelete(null);
      return queryClient.invalidateQueries({ queryKey: [resource] });
    },
    onError: (error) => {
      toast.error(errorMessage(error));
      setToDelete(null);
    },
  });

  const rows: T[] = query.data?.data ?? NO_ROWS;
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const range = pageRange(page, pageSize, total);
  const visibleColumns = columns.filter((column) => !hidden.has(column.id));
  // Coluna principal (a que não pode ser ocultada): é o título dos cartões e do painel lateral.
  const primaryColumn = columns.find((column) => column.hideable === false);
  const groupColumn = columns.find((column) => column.id === groupBy && column.groupValue);
  const groups = useMemo(
    () => (groupColumn?.groupValue ? groupRows(rows, groupColumn.groupValue) : null),
    [rows, groupColumn],
  );
  const hasActions = Boolean(onEdit || canDelete);
  const activeFilterCount = Object.keys(filterValues).length;
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  function toggleSort(column: DataTableColumn<T>) {
    if (!column.sortKey) return;
    setPage(0);
    if (sort?.key !== column.sortKey) setSort({ key: column.sortKey, order: "asc" });
    else if (sort.order === "asc") setSort({ key: column.sortKey, order: "desc" });
    else setSort(defaultSort);
  }

  function setFilter(id: string, value: string) {
    setPage(0);
    setFilterValues((current) => {
      const next = { ...current };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
  }

  function toggleGroup(key: string) {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const actionButtons = (row: T) => (
    <div className="flex justify-end gap-0.5">
      {onEdit && (canEditRow?.(row) ?? true) && (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={readOnly ? t("common.view") : t("common.edit")}
          onClick={() => onEdit(row)}
        >
          {readOnly ? <EyeIcon /> : <SquarePenIcon />}
        </Button>
      )}
      {canDelete && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-destructive hover:text-destructive"
          aria-label={t("common.delete")}
          onClick={() => setToDelete(row)}
        >
          <Trash2Icon />
        </Button>
      )}
    </div>
  );

  const renderRow = (row: T) => (
    <TableRow key={row.id}>
      {visibleColumns.map((column) => (
        <TableCell key={column.id} className={column.className}>
          {column.cell(row)}
        </TableCell>
      ))}
      {hasActions && <TableCell className="w-20">{actionButtons(row)}</TableCell>}
    </TableRow>
  );

  const emptyOrLoading = query.isPending ? (
    <LoadingRows count={5} />
  ) : query.isError ? (
    <Message tone="error">{errorMessage(query.error)}</Message>
  ) : rows.length === 0 ? (
    <Message>{t("table.noResults")}</Message>
  ) : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Barra de ferramentas */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 shadow-xs">
        {onCreate && (
          <Tooltip>
            <TooltipTrigger render={<Button size="icon-sm" onClick={onCreate} aria-label={createLabel ?? t("common.new")} />}>
              <PlusIcon />
            </TooltipTrigger>
            <TooltipContent>{createLabel ?? t("common.new")}</TooltipContent>
          </Tooltip>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t("common.search")}
              aria-label={t("common.search")}
              className="h-8 w-48 pl-8"
            />
          </div>

          {filters.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
                <SlidersHorizontalIcon />
                {t("common.filter")}
                {activeFilterCount > 0 && <Badge className="h-4 min-w-4 px-1">{activeFilterCount}</Badge>}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {filters.map((filter) => (
                  <DropdownMenuGroup key={filter.id}>
                    <DropdownMenuLabel>{filter.label}</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={filterValues[filter.id] ?? ""}
                      onValueChange={(value) => setFilter(filter.id, String(value))}
                    >
                      <DropdownMenuRadioItem value="">{t("common.all")}</DropdownMenuRadioItem>
                      {filter.options.map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                ))}
                {activeFilterCount > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => (setPage(0), setFilterValues({}))}>
                      {t("common.clearFilters")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="icon-sm" aria-label={t("table.columns")} />}
            >
              <Columns3Icon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t("table.columns")}</DropdownMenuLabel>
                {columns
                  .filter((column) => column.hideable !== false)
                  .map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={!hidden.has(column.id)}
                      onCheckedChange={(checked) =>
                        setHidden((current) => {
                          const next = new Set(current);
                          if (checked) next.delete(column.id);
                          else next.add(column.id);
                          return next;
                        })
                      }
                    >
                      {column.header}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex rounded-lg border p-0.5" role="group">
            <ViewButton current={view} value="list" onClick={setView} label={t("table.viewList")} icon={<ListIcon />} />
            <ViewButton
              current={view}
              value="cards"
              onClick={setView}
              label={t("table.viewCards")}
              icon={<LayoutGridIcon />}
            />
            <ViewButton
              current={view}
              value="split"
              onClick={setView}
              label={t("table.viewSplit")}
              icon={<PanelRightIcon />}
            />
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
        {view === "list" && (
          <>
            <div className="flex items-center gap-2 border-b px-3 py-1.5 text-xs text-muted-foreground">
              <LayersIcon className="size-3.5" />
              {t("table.groupBy")}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="xs" className="font-medium text-foreground" />}>
                  {groupColumn ? (
                    groupColumn.header
                  ) : (
                    <>
                      <PlusIcon /> {t("table.chooseColumn")}
                    </>
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-48">
                  <DropdownMenuRadioGroup
                    value={groupBy ?? ""}
                    onValueChange={(value) => {
                      setGroupBy(value ? String(value) : null);
                      setCollapsedGroups(new Set());
                    }}
                  >
                    <DropdownMenuRadioItem value="">{t("table.noGrouping")}</DropdownMenuRadioItem>
                    {columns
                      .filter((column) => column.groupValue)
                      .map((column) => (
                        <DropdownMenuRadioItem key={column.id} value={column.id}>
                          {column.header}
                        </DropdownMenuRadioItem>
                      ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {visibleColumns.map((column) => (
                    <TableHead key={column.id} className={cn("text-xs", column.className)}>
                      {column.sortKey ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column)}
                          className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                          aria-label={t("table.sortBy", { column: column.header })}
                        >
                          {column.header}
                          <SortIcon state={sort?.key === column.sortKey ? sort.order : undefined} />
                        </button>
                      ) : (
                        column.header
                      )}
                    </TableHead>
                  ))}
                  {hasActions && <TableHead className="w-20 text-right text-xs">{t("common.actions")}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {emptyOrLoading ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={visibleColumns.length + (hasActions ? 1 : 0)} className="p-0">
                      {emptyOrLoading}
                    </TableCell>
                  </TableRow>
                ) : groups && groupColumn ? (
                  groups.map((group) => (
                    <Fragment key={group.key}>
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableCell colSpan={visibleColumns.length + (hasActions ? 1 : 0)} className="py-1.5">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 text-xs font-medium"
                            onClick={() => toggleGroup(group.key)}
                            aria-expanded={!collapsedGroups.has(group.key)}
                          >
                            <ChevronDownIcon
                              className={cn("size-3.5 transition-transform", collapsedGroups.has(group.key) && "-rotate-90")}
                            />
                            {groupColumn.header}: {group.key || t("table.empty")}
                            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                              {group.rows.length}
                            </Badge>
                          </button>
                        </TableCell>
                      </TableRow>
                      {!collapsedGroups.has(group.key) && group.rows.map(renderRow)}
                    </Fragment>
                  ))
                ) : (
                  rows.map(renderRow)
                )}
              </TableBody>
            </Table>
          </>
        )}

        {view === "cards" &&
          (emptyOrLoading ?? (
            <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((row) => (
                <div key={row.id} className="flex flex-col gap-2 rounded-lg border bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{primaryColumn ? primaryColumn.cell(row) : titleOf(row)}</span>
                    {hasActions && actionButtons(row)}
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    {visibleColumns.filter((column) => column !== primaryColumn).map((column) => (
                      <Fragment key={column.id}>
                        <dt className="text-muted-foreground">{column.header}</dt>
                        <dd className="min-w-0 truncate">{column.cell(row)}</dd>
                      </Fragment>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          ))}

        {view === "split" &&
          (emptyOrLoading ?? (
            <div className="grid min-h-64 md:grid-cols-[minmax(14rem,1fr)_2fr]">
              <ul className="divide-y border-b md:border-r md:border-b-0">
                {rows.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(row.id)}
                      className={cn(
                        "w-full truncate px-3 py-2 text-left text-sm hover:bg-muted",
                        row.id === selectedId && "bg-muted font-medium",
                      )}
                    >
                      {titleOf(row)}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="p-4">
                {selected ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{primaryColumn ? primaryColumn.cell(selected) : titleOf(selected)}</h2>
                      {hasActions && actionButtons(selected)}
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                      {columns.filter((column) => column !== primaryColumn).map((column) => (
                        <Fragment key={column.id}>
                          <dt className="text-muted-foreground">{column.header}</dt>
                          <dd>{column.cell(selected)}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("table.selectRow")}</p>
                )}
              </div>
            </div>
          ))}

        {/* Rodapé: "A exibir 1–20 de N | Por página: 20" */}
        <div className="flex flex-wrap items-center gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
          <span>{t("table.showing", { ...range, total })}</span>
          <span className="text-border">|</span>
          <span className="flex items-center gap-1">
            {t("table.perPage")}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="xs" className="min-w-14 justify-between" />}>
                {pageSize}
                <ChevronDownIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-20">
                <DropdownMenuRadioGroup
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setPage(0);
                  }}
                >
                  {PAGE_SIZES.map((size) => (
                    <DropdownMenuRadioItem key={size} value={String(size)}>
                      {size}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("table.previous")}
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeftIcon />
            </Button>
            <span className="tabular-nums">
              {page + 1} / {pageCount}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("table.next")}
              disabled={page + 1 >= pageCount}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRightIcon />
            </Button>
          </span>
        </div>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("confirm.deleteTitle")}
        description={t("confirm.deleteDescription", { name: toDelete ? titleOf(toDelete) : "" })}
        confirmLabel={t("common.delete")}
        pending={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
      />
    </div>
  );
}

function SortIcon({ state }: { state?: "asc" | "desc" }) {
  if (state === "asc") return <ArrowUpIcon className="size-3" />;
  if (state === "desc") return <ArrowDownIcon className="size-3" />;
  return <ArrowUpDownIcon className="size-3 opacity-40" />;
}

function ViewButton({
  current,
  value,
  onClick,
  label,
  icon,
}: {
  current: ViewMode;
  value: ViewMode;
  onClick: (value: ViewMode) => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={current === value ? "secondary" : "ghost"}
            size="icon-xs"
            aria-label={label}
            aria-pressed={current === value}
            onClick={() => onClick(value)}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function LoadingRows({ count }: { count: number }) {
  return (
    <div className="flex flex-col gap-2 p-3">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </div>
  );
}

function Message({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return (
    <p className={cn("px-3 py-8 text-center text-sm text-muted-foreground", tone === "error" && "text-destructive")}>
      {children}
    </p>
  );
}
