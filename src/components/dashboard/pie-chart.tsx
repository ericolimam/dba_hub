"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface PieChartItem {
  key: string;
  /** Rótulo visível na legenda. */
  label: ReactNode;
  /** Nome em texto, para o detalhe e para leitores de ecrã. */
  name: string;
  value: number;
  /** Cor da fatia (ex.: a cor do ambiente). */
  color: string;
}

const SIZE = 160;
const RADIUS = SIZE / 2 - 4;
const CENTER = SIZE / 2;

/** Ponto na circunferência; 0 = topo, sentido dos ponteiros do relógio. */
function point(angle: number, radius = RADIUS) {
  const radians = (angle - 90) * (Math.PI / 180);
  return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) };
}

function slicePath(start: number, end: number) {
  const from = point(start);
  const to = point(end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${CENTER} ${CENTER} L ${from.x} ${from.y} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${to.x} ${to.y} Z`;
}

/** Fatias (só valores > 0), em graus a partir do topo. */
export function toSlices(items: PieChartItem[], total: number) {
  const slices: { item: PieChartItem; start: number; end: number; middle: number }[] = [];
  let angle = 0;
  for (const item of items) {
    if (item.value <= 0 || total <= 0) continue;
    const sweep = (item.value / total) * 360;
    slices.push({ item, start: angle, end: angle + sweep, middle: angle + sweep / 2 });
    angle += sweep;
  }
  return slices;
}

/**
 * Gráfico de pizza (parte de um todo). A legenda é uma tabela com nome, valor e percentagem,
 * que serve também de vista em tabela; passar o rato por uma fatia ou por uma linha da legenda (ou focá-la)
 * destaca a fatia e a linha, com o valor e a percentagem.
 */
export function PieChart({
  title,
  description,
  items,
  unit,
  empty,
}: {
  title: string;
  description?: string;
  items: PieChartItem[];
  /** Texto do valor no detalhe, ex.: "{count} bancos de dados". */
  unit: (count: number) => string;
  empty: string;
}) {
  const t = useTranslations("pages.dashboard");
  const format = useFormatter();
  const [active, setActive] = useState<string | null>(null);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const percent = (value: number) =>
    format.number(total ? value / total : 0, { style: "percent", maximumFractionDigits: 0 });
  const detail = (item: PieChartItem) => `${item.name}: ${unit(item.value)} (${percent(item.value)})`;

  const slices = toSlices(items, total);

  return (
    <Card size="sm" className="gap-3">
      <CardHeader className="px-4">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4">
        {total === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">{empty}</p>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
              <svg
                viewBox={`0 0 ${SIZE} ${SIZE}`}
                width={SIZE}
                height={SIZE}
                aria-hidden
                onMouseLeave={() => setActive(null)}
              >
                {slices.length === 1 ? (
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    fill={slices[0]!.item.color}
                    onMouseEnter={() => setActive(slices[0]!.item.key)}
                  />
                ) : (
                  slices.map((slice) => {
                    const isActive = slice.item.key === active;
                    // A fatia ativa afasta-se um pouco do centro
                    const offset = isActive ? point(slice.middle, 4) : { x: CENTER, y: CENTER };
                    return (
                      <path
                        key={slice.item.key}
                        d={slicePath(slice.start, slice.end)}
                        fill={slice.item.color}
                        // Separação de 2px entre fatias, na cor do fundo do cartão
                        stroke="var(--color-card)"
                        strokeWidth={2}
                        strokeLinejoin="round"
                        transform={`translate(${offset.x - CENTER} ${offset.y - CENTER})`}
                        className={cn(
                          "transition-[opacity,transform] duration-150",
                          active && !isActive && "opacity-40",
                        )}
                        onMouseEnter={() => setActive(slice.item.key)}
                      />
                    );
                  })
                )}
              </svg>
            </div>

            <table className="w-full border-separate border-spacing-y-1 text-sm">
              <caption className="sr-only">{title}</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">{t("category")}</th>
                  <th scope="col">{t("total")}</th>
                  <th scope="col">{t("share")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.key}
                    tabIndex={0}
                    aria-label={detail(item)}
                    onMouseEnter={() => setActive(item.key)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(item.key)}
                    onBlur={() => setActive(null)}
                    className={cn(
                      "focus-visible:[&>td]:bg-muted/60 outline-none [&>td]:py-1",
                      item.key === active && "[&>td]:bg-muted/60",
                      item.value === 0 && "text-muted-foreground",
                    )}
                  >
                    <td className="max-w-0 rounded-l-md pr-3 pl-1.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden
                          className="size-3 shrink-0 rounded-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                    </td>
                    <td className="w-12 text-right font-medium tabular-nums">{format.number(item.value)}</td>
                    <td className="text-muted-foreground w-14 rounded-r-md pr-1.5 text-right tabular-nums">
                      {percent(item.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
