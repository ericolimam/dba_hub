import { cn } from "@/lib/utils";

// Altura da linha e recuo da barra (metade da altura, para começar no centro de cada ponto)
const SIZES = {
  sm: { height: "h-2", bar: "inset-x-1" },
  md: { height: "h-3", bar: "inset-x-1.5" },
  lg: { height: "h-5", bar: "inset-x-2.5" },
} as const;

/**
 * Motivo gráfico da TML: uma barra amarela com um ponto preto em cada extremo, como uma
 * linha de transporte entre duas estações. No tema escuro os pontos ficam brancos, como no
 * logótipo em negativo; em faixas pretas (`onDark`) ganham antes um aro amarelo.
 */
export function TransitLine({
  className,
  size = "md",
  onDark = false,
}: {
  className?: string;
  size?: keyof typeof SIZES;
  onDark?: boolean;
}) {
  const { height, bar } = SIZES[size];
  const dot = cn("relative aspect-square h-full rounded-full bg-[var(--tml-black)]", onDark ? "ring-2 ring-brand" : "dark:bg-white");
  return (
    <span aria-hidden className={cn("relative flex items-center justify-between", height, className)}>
      <span className={cn("absolute inset-y-0 bg-brand", bar)} />
      <span className={dot} />
      <span className={dot} />
    </span>
  );
}
