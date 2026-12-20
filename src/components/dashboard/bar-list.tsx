"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface BarListItem {
  key: string;
  /** Rótulo visível da linha (pode ter logótipo ou ponto de cor). */
  label: ReactNode;
  /** Nome em texto, para o detalhe ao passar o rato e para leitores de ecrã. */
  name: string;
  value: number;
}

/**
 * Gráfico de barras horizontais de uma só série, feito como tabela: cada linha tem o rótulo,
 * a barra (proporcional ao maior valor, 4px arredondada só na ponta) e o valor no fim.
 * Ao passar o rato ou focar a linha mostra o nome, o valor e a percentagem do total.
 */
export function BarList({
  title,
  description,
  items,
  unit,
  empty,
  maxRows = 8,
}: {
  title: string;
  description?: string;
  items: BarListItem[];
  /** Texto do valor no detalhe, ex.: "{count} bancos de dados". */
  unit: (count: number) => string;
  empty: string;
  /** Linhas visíveis; o resto junta-se em "Outros". */
  maxRows?: number;
}) {
  const t = useTranslations("pages.dashboard");
  const format = useFormatter();
  const total = items.reduce((sum, item) => sum + item.value, 0);
  // Mais de maxRows categorias: as menores juntam-se numa linha "Outros"
  const rows =
    items.length > maxRows
      ? [
          ...items.slice(0, maxRows - 1),
          {
            key: "__others__",
            name: t("others", { count: 0 }),
            label: <span className="text-muted-foreground">{t("others", { count: items.length - maxRows + 1 })}</span>,
            value: items.slice(maxRows - 1).reduce((sum, item) => sum + item.value, 0),
          },
        ]
      : items;
  const max = Math.max(1, ...rows.map((row) => row.value));

  return (
    <Card size="sm" className="gap-3">
      <CardHeader className="px-4">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
        ) : (
          <table className="w-full border-separate border-spacing-y-1 text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">{t("category")}</th>
                <th scope="col">{t("share")}</th>
                <th scope="col">{t("total")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const share = total ? row.value / total : 0;
                const detail = `${row.name}: ${unit(row.value)} (${format.number(share, { style: "percent", maximumFractionDigits: 0 })})`;
                return (
                  <tr
                    key={row.key}
                    tabIndex={0}
                    aria-label={detail}
                    className="group relative outline-none [&>td]:py-1 hover:[&>td]:bg-muted/60 focus-visible:[&>td]:bg-muted/60"
                  >
                    <td className="w-[45%] max-w-0 rounded-l-md pr-3 pl-1.5">
                      <span className="block truncate">{row.label}</span>
                    </td>
                    <td className="relative">
                      {row.value > 0 && (
                        <span
                          aria-hidden
                          className="block h-3.5 rounded-r-[4px] bg-chart-bar"
                          style={{ width: `${(row.value / max) * 100}%` }}
                        />
                      )}
                      {/* Detalhe ao passar o rato ou com o foco do teclado */}
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background shadow-md group-hover:block group-focus-visible:block"
                      >
                        {detail}
                      </span>
                    </td>
                    <td className="w-12 rounded-r-md pr-1.5 text-right font-medium tabular-nums">
                      {format.number(row.value)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
