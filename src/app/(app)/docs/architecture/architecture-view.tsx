"use client";

import { Fragment, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowDownIcon, ArrowRightIcon, FileDownIcon, LoaderCircleIcon } from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ArchitectureDocument, Block } from "./architecture-doc";

/** Texto com `código` em letra monoespaçada. */
export function RichText({ text }: { text: string }) {
  return text.split("`").map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]">
        {part}
      </code>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="text-sm leading-relaxed">
          <RichText text={block.text} />
        </p>
      );
    case "list":
      return (
        <ul className="marker:text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          {block.items.map((item) => (
            <li key={item}>
              <RichText text={item} />
            </li>
          ))}
        </ul>
      );
    case "code":
      return (
        <pre className="bg-muted overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-relaxed">
          {block.lines.join("\n")}
        </pre>
      );
    case "flow":
      return (
        <ol className="flex flex-col items-stretch gap-2 md:flex-row">
          {block.steps.map((step, index) => (
            <li key={step.title} className="flex flex-col items-center gap-2 md:flex-1 md:flex-row">
              <div className="bg-card w-full flex-1 self-stretch rounded-lg border border-l-4 border-l-brand p-3 shadow-xs">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="text-muted-foreground mt-0.5 text-xs leading-snug">
                  <RichText text={step.detail} />
                </p>
              </div>
              {index < block.steps.length - 1 && (
                <>
                  <ArrowRightIcon aria-hidden className="text-muted-foreground hidden size-4 shrink-0 md:block" />
                  <ArrowDownIcon aria-hidden className="text-muted-foreground size-4 shrink-0 md:hidden" />
                </>
              )}
            </li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                {block.columns.map((column) => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {block.rows.map((row, rowIndex) => (
                <TableRow key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <TableCell
                      key={cellIndex}
                      className={cn(
                        "align-top whitespace-normal",
                        block.mono?.includes(cellIndex) && "font-mono text-xs",
                      )}
                    >
                      <RichText text={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      );
  }
}

export function ArchitectureView({ document }: { document: ArchitectureDocument }) {
  const t = useTranslations("docs.architecture");
  const format = useFormatter();
  const user = useCurrentUser();
  const [exporting, setExporting] = useState(false);

  async function exportPdf() {
    setExporting(true);
    try {
      const { exportArchitecturePdf } = await import("./export-pdf");
      await exportArchitecturePdf(document, {
        generated: t("pdf.generated", {
          date: format.dateTime(new Date(), { dateStyle: "long", timeStyle: "short" }),
          user: user.name,
        }),
        contents: t("contents"),
        page: (page, pages) => t("pdf.page", { page, pages }),
      });
    } catch {
      toast.error(t("pdf.error"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label={t("contents")} className="lg:sticky lg:top-16 lg:self-start">
        <Card size="sm">
          <CardContent className="space-y-3">
            <Button onClick={exportPdf} disabled={exporting} className="w-full">
              {exporting ? <LoaderCircleIcon className="animate-spin" /> : <FileDownIcon />}
              {t("export")}
            </Button>
            <div>
              <p className="text-muted-foreground mb-1.5 text-xs font-medium tracking-wide uppercase">{t("contents")}</p>
              <ol className="space-y-0.5 text-sm">
                {document.sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="hover:bg-muted focus-visible:ring-ring/50 block rounded px-2 py-1 outline-none focus-visible:ring-3"
                    >
                      <span className="text-muted-foreground mr-1.5 tabular-nums">{index + 1}.</span>
                      {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </CardContent>
        </Card>
      </nav>

      <Card>
        <CardContent className="space-y-8">
          {document.sections.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-16 space-y-3">
              <h2 id={`${section.id}-title`} className="font-heading border-b pb-1.5 text-lg font-semibold">
                <span className="text-muted-foreground mr-2 tabular-nums">{index + 1}.</span>
                {section.title}
              </h2>
              {section.blocks.map((block, blockIndex) => (
                <BlockView key={blockIndex} block={block} />
              ))}
            </section>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
