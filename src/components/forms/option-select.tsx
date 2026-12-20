"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Option {
  id: string;
  name: string;
  active: boolean;
}

interface Props<T extends Option> {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: T[] | undefined;
  placeholder: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Mantém visível uma opção inativa já escolhida (registos antigos). */
  keepId?: string | null;
  renderOption?: (option: T) => ReactNode;
  /** Campo opcional: acrescenta uma primeira opção que limpa o valor (ex.: "(nenhum)"). */
  emptyLabel?: string;
}

/** Valor interno da opção vazia (o Select não aceita a string vazia como item). */
const EMPTY = "__none__";

/** Select de um cadastro: só mostra registos ativos (mais o atual, se estiver inativo). */
export function OptionSelect<T extends Option>({
  id,
  value,
  onChange,
  onBlur,
  options,
  placeholder,
  invalid,
  disabled,
  keepId,
  renderOption = (option) => option.name,
  emptyLabel,
}: Props<T>) {
  const t = useTranslations("common");
  const visible = (options ?? []).filter((option) => option.active || option.id === keepId);

  return (
    <Select
      value={value || (emptyLabel ? EMPTY : null)}
      onValueChange={(next) => onChange(!next || next === EMPTY ? "" : next)}
      disabled={disabled || !options}
    >
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid} onBlur={onBlur}>
        <SelectValue placeholder={placeholder}>
          {(current: string | null) => {
            const option = visible.find((item) => item.id === current);
            if (option) return renderOption(option);
            return current === EMPTY && emptyLabel ? emptyLabel : placeholder;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {emptyLabel && (
          <SelectItem value={EMPTY}>
            <span className="text-muted-foreground">{emptyLabel}</span>
          </SelectItem>
        )}
        {visible.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {renderOption(option)}
            {!option.active && <span className="text-xs text-muted-foreground">{t("inactiveSuffix")}</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
