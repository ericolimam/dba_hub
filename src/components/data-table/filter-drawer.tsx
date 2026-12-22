"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { DataTableFilter, SortState } from "./types";

/** A partir deste número de opções, o filtro mostra um campo de pesquisa. */
const SEARCH_THRESHOLD = 8;
const SORT = "$sort";

interface Props {
  filters: DataTableFilter[];
  values: Record<string, string>;
  /** Valor vazio = todos. */
  onChange: (id: string, value: string) => void;
  /** Colunas por que se pode ordenar (`key` é o campo enviado ao backend). */
  sortOptions: { key: string; label: string }[];
  sort: SortState | undefined;
  defaultSort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  /** Limpa todos os filtros e repõe a ordenação. */
  onClear: () => void;
  total: number;
  /** O total ainda é o da seleção anterior. */
  updating: boolean;
}

/**
 * Painel lateral de filtros das listas: uma linha por filtro com o valor escolhido, que abre as suas opções.
 * Cada escolha aplica-se logo à lista; o botão do fundo mostra quantos registos há e fecha o painel.
 */
export function FilterDrawer(props: Props) {
  const t = useTranslations();
  const activeCount = Object.keys(props.values).length;
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <SlidersHorizontalIcon />
        {t("common.filter")}
        {activeCount > 0 && <Badge className="h-4 min-w-4 px-1">{activeCount}</Badge>}
      </SheetTrigger>
      <SheetContent
        showCloseButton={false}
        overlayClassName="bg-black/50 supports-backdrop-filter:backdrop-blur-none"
        className="gap-0 data-[side=right]:w-full"
      >
        <DrawerBody {...props} />
      </SheetContent>
    </Sheet>
  );
}

/** Montado só com o painel aberto: ao reabrir, começa sempre na lista de filtros. */
function DrawerBody({
  filters,
  values,
  onChange,
  sortOptions,
  sort,
  defaultSort,
  onSortChange,
  onClear,
  total,
  updating,
}: Props) {
  const t = useTranslations();
  const [section, setSection] = useState<string | null>(null);
  // Ao voltar à lista, o foco regressa à linha de onde se partiu
  const [lastSection, setLastSection] = useState<string | null>(null);
  const openSection = (id: string) => (setSection(id), setLastSection(id));
  const back = () => setSection(null);

  const filter = filters.find((item) => item.id === section);
  const sortChanged = sort?.key !== defaultSort?.key || sort?.order !== defaultSort?.order;
  const sortLabel = sortOptions.find((option) => option.key === sort?.key)?.label;
  const directionLabel = (order: SortState["order"]) => t(order === "asc" ? "table.ascending" : "table.descending");

  if (section === SORT) {
    const order = sort?.order ?? "asc";
    return (
      <>
        <Header title={t("table.sort")} left={<BackButton onClick={back} />} />
        <div className="flex-1 overflow-y-auto p-4">
          <div role="group" aria-label={t("table.direction")} className="mb-4 grid grid-cols-2 gap-1 rounded-full border p-1">
            {(["asc", "desc"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={order === value}
                disabled={!sort}
                onClick={() => sort && onSortChange({ key: sort.key, order: value })}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  order === value ? "bg-primary font-medium text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {directionLabel(value)}
              </button>
            ))}
          </div>
          <OptionList
            label={t("table.sort")}
            options={sortOptions.map(({ key, label }) => ({ value: key, label }))}
            value={sort?.key ?? ""}
            onSelect={(key) => (onSortChange({ key, order }), back())}
          />
        </div>
      </>
    );
  }

  if (filter) {
    return (
      <>
        <Header
          title={filter.label}
          left={<BackButton onClick={back} />}
          onClear={values[filter.id] ? () => onChange(filter.id, "") : undefined}
        />
        <FilterOptions
          filter={filter}
          value={values[filter.id] ?? ""}
          onSelect={(value) => (onChange(filter.id, value), back())}
        />
      </>
    );
  }

  return (
    <>
      <Header
        title={t("common.filter")}
        left={
          <SheetClose render={<Button size="icon-sm" className="rounded-full" aria-label={t("common.close")} />}>
            <XIcon />
          </SheetClose>
        }
        onClear={Object.keys(values).length > 0 || sortChanged ? onClear : undefined}
      />
      <div className="flex-1 overflow-y-auto p-2">
        <ul>
          {sortOptions.length > 0 && (
            <SectionRow
              label={t("table.sort")}
              value={sort && sortLabel ? `${sortLabel} · ${directionLabel(sort.order)}` : "—"}
              active={sortChanged}
              autoFocus={lastSection === SORT}
              onClick={() => openSection(SORT)}
            />
          )}
          {filters.map((item) => {
            const value = values[item.id];
            return (
              <SectionRow
                key={item.id}
                label={item.label}
                value={value ? (item.options.find((option) => option.value === value)?.label ?? value) : t("common.all")}
                active={Boolean(value)}
                autoFocus={lastSection === item.id}
                onClick={() => openSection(item.id)}
              />
            );
          })}
        </ul>
        <div className="px-3 pt-4 pb-2">
          <SheetClose
            render={<Button size="lg" className={cn("rounded-full px-6", updating && "opacity-80")} aria-busy={updating} />}
          >
            {t("table.showResults", { count: total })}
            <ChevronRightIcon />
          </SheetClose>
        </div>
      </div>
    </>
  );
}

function Header({ title, left, onClear }: { title: string; left: ReactNode; onClear?: () => void }) {
  const t = useTranslations("table");
  return (
    <div className="grid grid-cols-[5rem_1fr_5rem] items-center border-b px-4 py-3">
      <div>{left}</div>
      <SheetTitle className="truncate text-center text-lg">{title}</SheetTitle>
      <div className="text-right">
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-sm text-sm underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {t("clear")}
          </button>
        )}
      </div>
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("table");
  return (
    <Button size="icon-sm" className="rounded-full" aria-label={t("back")} onClick={onClick} autoFocus>
      <ChevronLeftIcon />
    </Button>
  );
}

function SectionRow({
  label,
  value,
  active,
  autoFocus,
  onClick,
}: {
  label: string;
  value: string;
  active: boolean;
  autoFocus: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        autoFocus={autoFocus}
        className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{label}</span>{" "}
          <span className={cn("block truncate text-xs", active ? "font-medium text-foreground" : "text-muted-foreground")}>
            {value}
          </span>
        </span>
        {active && <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand" />}
        <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
      </button>
    </li>
  );
}

function FilterOptions({
  filter,
  value,
  onSelect,
}: {
  filter: DataTableFilter;
  value: string;
  onSelect: (value: string) => void;
}) {
  const t = useTranslations();
  const [search, setSearch] = useState("");
  const term = normalize(search);
  const options = term ? filter.options.filter((option) => normalize(option.label).includes(term)) : filter.options;
  return (
    <>
      {filter.options.length > SEARCH_THRESHOLD && (
        <div className="relative px-4 pt-4">
          <SearchIcon className="pointer-events-none absolute top-6.5 left-6.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("common.search")}
            aria-label={t("common.search")}
            className="h-9 pl-8"
          />
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-4">
        <OptionList
          label={filter.label}
          options={term ? options : [{ value: "", label: t("common.all") }, ...options]}
          value={value}
          onSelect={onSelect}
        />
        {options.length === 0 && term && (
          <p className="py-4 text-center text-muted-foreground">{t("table.noOptions")}</p>
        )}
      </div>
    </>
  );
}

/** Pesquisa sem distinguir maiúsculas nem acentos. */
const normalize = (value: string) =>
  value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

function OptionList({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onSelect: (value: string) => void;
}) {
  return (
    <ul aria-label={label}>
      {options.map((option) => (
        <li key={option.value}>
          <button
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onSelect(option.value)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              option.value === value && "bg-muted font-medium",
            )}
          >
            <span className="min-w-0 flex-1 break-words">{option.label}</span>
            {option.value === value && <CheckIcon aria-hidden className="size-4 shrink-0" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
