"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Cores sugeridas (vermelho, laranja, âmbar, verde, azul-petróleo, azul, índigo, violeta, rosa, cinzento). */
const PRESETS = ["#dc2626", "#ea580c", "#f59e0b", "#16a34a", "#0d9488", "#2563eb", "#4f46e5", "#7c3aed", "#db2777", "#64748b"];
const HEX = /^#[0-9a-f]{6}$/i;

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  disabled?: boolean;
}

/** Seletor de cor: amostras sugeridas, seletor nativo e o código #rrggbb editável. */
export function ColorField({ id, value, onChange, onBlur, invalid, disabled }: Props) {
  const valid = HEX.test(value);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={value}
          value={valid ? value.toLowerCase() : "#000000"}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5 disabled:cursor-not-allowed"
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          onBlur={onBlur}
          aria-invalid={invalid}
          disabled={disabled}
          maxLength={7}
          className="w-28 font-mono uppercase"
          placeholder="#RRGGBB"
        />
      </div>
      {!disabled && (
        <div className="flex flex-wrap gap-1.5" role="group">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              title={preset}
              aria-label={preset}
              aria-pressed={value.toLowerCase() === preset}
              className={cn(
                "size-6 rounded-full border-2 border-transparent ring-offset-background transition-transform hover:scale-110",
                value.toLowerCase() === preset && "ring-2 ring-ring ring-offset-2",
              )}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
