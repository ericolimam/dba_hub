"use client";

import type { ReactNode } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Option {
  id: string;
  name: string;
}

interface Props<T extends Option> {
  id: string;
  /** Id da opção escolhida ("" quando não há nenhuma). */
  value: string;
  onChange: (value: string) => void;
  options: T[] | undefined;
  placeholder: string;
  /** Texto quando a pesquisa não encontra nada. */
  emptyText: string;
  clearLabel: string;
  openLabel: string;
  disabled?: boolean;
  renderOption?: (option: T) => ReactNode;
  className?: string;
}

/** Lista pesquisável (escrever filtra as opções), para listas longas como os serviços. */
export function SearchSelect<T extends Option>({
  id,
  value,
  onChange,
  options,
  placeholder,
  emptyText,
  clearLabel,
  openLabel,
  disabled,
  renderOption = (option) => option.name,
  className,
}: Props<T>) {
  const items = options ?? [];
  const selected = items.find((option) => option.id === value) ?? null;

  return (
    <Combobox.Root
      items={items}
      value={selected}
      onValueChange={(next) => onChange((next as T | null)?.id ?? "")}
      itemToStringLabel={(option: T) => option.name}
      isItemEqualToValue={(item: T, current: T) => item.id === current.id}
      disabled={disabled || !options}
      autoHighlight
    >
      <Combobox.InputGroup
        className={cn(
          "relative flex h-8 w-full items-center rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-disabled:opacity-50 dark:bg-input/30",
          className,
        )}
      >
        <SearchIcon className="pointer-events-none ml-2.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <Combobox.Input
          id={id}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground md:text-sm"
        />
        {selected && (
          <Combobox.Clear
            aria-label={clearLabel}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </Combobox.Clear>
        )}
        <Combobox.Trigger
          aria-label={openLabel}
          className="mr-1 flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        >
          <ChevronDownIcon className="size-4" />
        </Combobox.Trigger>
      </Combobox.InputGroup>

      <Combobox.Portal>
        <Combobox.Positioner className="isolate z-50" sideOffset={4}>
          <Combobox.Popup className="max-h-(--available-height) w-(--anchor-width) min-w-48 origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0">
            <Combobox.Empty className="px-3 py-4 text-center text-sm text-muted-foreground empty:hidden">
              {emptyText}
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(20rem,var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:p-0">
              {(option: T) => (
                <Combobox.Item
                  key={option.id}
                  value={option}
                  className="relative flex cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {renderOption(option)}
                  <Combobox.ItemIndicator className="absolute right-2 flex size-4 items-center justify-center">
                    <CheckIcon className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
