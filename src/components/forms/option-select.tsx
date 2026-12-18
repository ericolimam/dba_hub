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
}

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
}: Props<T>) {
  const t = useTranslations("common");
  const visible = (options ?? []).filter((option) => option.active || option.id === keepId);

  return (
    <Select value={value || null} onValueChange={(next) => onChange(next ?? "")} disabled={disabled || !options}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid} onBlur={onBlur}>
        <SelectValue placeholder={placeholder}>
          {(current: string | null) => {
            const option = visible.find((item) => item.id === current);
            return option ? renderOption(option) : placeholder;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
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
