"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Option {
  id: string;
  name: string;
}

interface Props<T extends Option> {
  id: string;
  /** Ids das opções escolhidas. */
  value: string[];
  onChange: (value: string[]) => void;
  options: T[] | undefined;
  placeholder: string;
  /** Texto quando a pesquisa não encontra nada. */
  emptyText: string;
  openLabel: string;
  /** Nome acessível do botão que retira uma opção (recebe o nome da opção). */
  removeLabel: (name: string) => string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
}

/** Escolha de várias opções com pesquisa; as escolhidas aparecem como etiquetas que se podem retirar. */
export function MultiSearchSelect<T extends Option>({
  id,
  value,
  onChange,
  options,
  placeholder,
  emptyText,
  openLabel,
  removeLabel,
  disabled,
  className,
  "aria-invalid": invalid,
}: Props<T>) {
  const items = options ?? [];
  const selected = value
    .map((selectedId) => items.find((option) => option.id === selectedId))
    .filter((option): option is T => Boolean(option));

  return (
    <Combobox.Root
      multiple
      items={items}
      value={selected}
      onValueChange={(next) => onChange((next as T[]).map((option) => option.id))}
      itemToStringLabel={(option: T) => option.name}
      isItemEqualToValue={(item: T, current: T) => item.id === current.id}
      disabled={disabled || !options}
      autoHighlight
    >
      <Combobox.Chips
        aria-invalid={invalid}
        className={cn(
          "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent px-1.5 py-1 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30",
          className,
        )}
      >
        <Combobox.Value>
          {(chosen: T[]) => (
            <>
              {chosen.map((option) => (
                <Combobox.Chip
                  key={option.id}
                  className="flex items-center gap-1 rounded-md bg-secondary py-0.5 pr-0.5 pl-1.5 text-xs text-secondary-foreground outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {option.name}
                  <Combobox.ChipRemove
                    aria-label={removeLabel(option.name)}
                    className="flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <XIcon className="size-3" />
                  </Combobox.ChipRemove>
                </Combobox.Chip>
              ))}
              <Combobox.Input
                id={id}
                placeholder={chosen.length === 0 ? placeholder : undefined}
                className="h-6 min-w-24 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
              />
            </>
          )}
        </Combobox.Value>
        <Combobox.Trigger
          aria-label={openLabel}
          className="ml-auto flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        >
          <ChevronDownIcon className="size-4" />
        </Combobox.Trigger>
      </Combobox.Chips>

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
                  {option.name}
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
