import { jsPDF } from "jspdf";
import { pdfFileName } from "@/lib/pdf-file-name";
import type { ArchitectureDocument, Block } from "./architecture-doc";

/** Textos já traduzidos (o PDF sai no idioma da interface). */
export interface ArchitecturePdfLabels {
  generated: string;
  contents: string;
  page: (page: number, pages: number) => string;
}

// A4 vertical, em mm
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 16;
const CONTENT_W = PAGE_W - 2 * MARGIN;
const FOOTER_Y = PAGE_H - 9;
const BOTTOM = PAGE_H - 16;

const BLACK = "#141414";
const YELLOW = "#ffdd00";
const MUTED = "#6b6b6b";
const BORDER = "#d4d4d4";
const SHADE = "#f4f4f5";

/** As fontes base do PDF (WinAnsi) não têm os traços da árvore: troca-os por ASCII. */
export function pdfSafe(text: string) {
  return text
    .replaceAll("├─", "|-")
    .replaceAll("└─", "`-")
    .replaceAll("│", "|")
    .replaceAll("→", "->")
    .replaceAll("≤", "<=");
}

/** Tira as marcas de `código` (no PDF o texto corrido fica numa só letra). */
const plain = (text: string) => pdfSafe(text.replaceAll("`", ""));

/** Gera e descarrega o documento de arquitetura em PDF. */
export async function exportArchitecturePdf(document: ArchitectureDocument, labels: ArchitecturePdfLabels) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setProperties({ title: document.title, subject: document.subtitle, creator: "DBA Hub" });
  let y = 0;

  const font = (size: number, style: "normal" | "bold" = "normal", color = BLACK, family = "helvetica") => {
    doc.setFont(family, style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  /** Altura de linha (mm) para um tamanho de letra (pt). */
  const lineHeight = (size: number) => size * 0.42;

  const newPage = () => {
    doc.addPage();
    // Faixa compacta nas páginas seguintes
    doc.setFillColor(BLACK);
    doc.rect(0, 0, PAGE_W, 9, "F");
    doc.setFillColor(YELLOW);
    doc.rect(0, 0, 2, 9, "F");
    font(8, "bold", "#ffffff");
    doc.text(`DBA Hub · ${document.title}`, MARGIN, 5.8);
    y = 18;
  };
  /** Garante espaço para `height` mm; senão muda de página. */
  const ensure = (height: number) => {
    if (y + height > BOTTOM) newPage();
  };

  // ---------- Capa / cabeçalho da 1.ª página ----------
  doc.setFillColor(BLACK);
  doc.rect(0, 0, PAGE_W, 34, "F");
  doc.setFillColor(YELLOW);
  doc.rect(0, 0, 2.5, 34, "F");
  font(8, "normal", YELLOW);
  doc.text("DBA HUB", MARGIN, 11);
  font(20, "bold", "#ffffff");
  doc.text(document.title, MARGIN, 21);
  font(8.5, "normal", "#d0d0d0");
  doc.text(doc.splitTextToSize(document.subtitle, CONTENT_W) as string[], MARGIN, 28);
  y = 42;
  font(8, "normal", MUTED);
  doc.text(labels.generated, MARGIN, y);
  y += 8;

  // Índice
  font(11, "bold");
  doc.text(labels.contents, MARGIN, y);
  y += 6;
  font(9.5, "normal");
  document.sections.forEach((section, index) => {
    doc.text(`${index + 1}.  ${section.title}`, MARGIN + 2, y);
    y += 5.2;
  });
  y += 4;

  // ---------- Blocos ----------
  const paragraph = (text: string, size = 9.5, indent = 0, bullet = false) => {
    font(size);
    const width = CONTENT_W - indent - (bullet ? 4 : 0);
    const lines = doc.splitTextToSize(plain(text), width) as string[];
    const height = lineHeight(size) * 1.25;
    for (const [index, line] of lines.entries()) {
      ensure(height);
      if (bullet && index === 0) {
        doc.setFillColor(MUTED);
        doc.circle(MARGIN + indent + 1.2, y - 1.15, 0.6, "F");
      }
      doc.text(line, MARGIN + indent + (bullet ? 4 : 0), y);
      y += height;
    }
  };

  const code = (lines: string[]) => {
    const size = 7.5;
    const height = lineHeight(size) * 1.3;
    let index = 0;
    while (index < lines.length) {
      ensure(height + 4);
      // Quantas linhas cabem nesta página
      const room = Math.max(1, Math.floor((BOTTOM - y - 3) / height));
      const chunk = lines.slice(index, index + room);
      const boxHeight = chunk.length * height + 3;
      doc.setFillColor(SHADE);
      doc.setDrawColor(BORDER);
      doc.setLineWidth(0.2);
      doc.roundedRect(MARGIN, y - 1, CONTENT_W, boxHeight, 1.2, 1.2, "FD");
      font(size, "normal", BLACK, "courier");
      let ly = y + height - 0.4;
      for (const line of chunk) {
        doc.text(pdfSafe(line), MARGIN + 2.5, ly);
        ly += height;
      }
      y += boxHeight + 1;
      index += chunk.length;
    }
  };

  const flow = (steps: { title: string; detail: string }[]) => {
    const gap = 6;
    const width = (CONTENT_W - gap * (steps.length - 1)) / steps.length;
    font(7.5);
    const details = steps.map((step) => doc.splitTextToSize(plain(step.detail), width - 4) as string[]);
    const height = 9 + Math.max(...details.map((lines) => lines.length)) * lineHeight(7.5) * 1.25 + 2;
    ensure(height + 2);
    steps.forEach((step, index) => {
      const x = MARGIN + index * (width + gap);
      doc.setFillColor("#ffffff");
      doc.setDrawColor(BORDER);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, y, width, height, 1.5, 1.5, "FD");
      doc.setFillColor(YELLOW);
      doc.rect(x, y + 0.5, 1.2, height - 1, "F");
      font(9, "bold");
      doc.text(doc.splitTextToSize(plain(step.title), width - 4)[0] as string, x + 3, y + 5.5);
      font(7.5, "normal", MUTED);
      doc.text(details[index]!, x + 3, y + 10);
      if (index < steps.length - 1) {
        // Seta entre caixas
        const ax = x + width + 1;
        const ay = y + height / 2;
        doc.setDrawColor(MUTED);
        doc.setLineWidth(0.4);
        doc.line(ax, ay, ax + gap - 2, ay);
        doc.setFillColor(MUTED);
        doc.triangle(ax + gap - 2, ay - 1.2, ax + gap - 2, ay + 1.2, ax + gap - 0.6, ay, "F");
      }
    });
    y += height + 7;
  };

  const table = (block: Extract<Block, { type: "table" }>) => {
    const fractions = block.widths ?? block.columns.map(() => 1 / block.columns.length);
    const widths = fractions.map((fraction) => fraction * CONTENT_W);
    const size = 7.5;
    const line = lineHeight(size) * 1.25;
    const pad = 1.6;
    const isMono = (column: number) => block.mono?.includes(column) ?? false;

    const cells = (row: string[], header = false) =>
      row.map((text, column) => {
        if (header) font(size, "bold");
        else font(size, "normal", BLACK, isMono(column) ? "courier" : "helvetica");
        return doc.splitTextToSize(plain(text), widths[column]! - 2 * pad) as string[];
      });
    const drawRow = (lines: string[][], header: boolean) => {
      const height = Math.max(...lines.map((cell) => cell.length)) * line + 2 * pad;
      let x = MARGIN;
      if (header) {
        doc.setFillColor(BLACK);
        doc.rect(MARGIN, y, CONTENT_W, height, "F");
      }
      lines.forEach((cell, column) => {
        if (header) font(size, "bold", "#ffffff");
        else font(size, "normal", BLACK, isMono(column) ? "courier" : "helvetica");
        doc.text(cell, x + pad, y + pad + line - 0.9);
        x += widths[column]!;
      });
      doc.setDrawColor("#e5e5e5");
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y + height, MARGIN + CONTENT_W, y + height);
      y += height;
    };

    const head = cells(block.columns, true);
    const headHeight = Math.max(...head.map((cell) => cell.length)) * line + 2 * pad;
    ensure(headHeight + line + 2 * pad);
    drawRow(head, true);
    for (const row of block.rows) {
      const lines = cells(row);
      const height = Math.max(...lines.map((cell) => cell.length)) * line + 2 * pad;
      if (y + height > BOTTOM) {
        newPage();
        drawRow(head, true); // repete o cabeçalho da tabela
      }
      drawRow(lines, false);
    }
    y += 4;
  };

  document.sections.forEach((section, index) => {
    ensure(18);
    y += 3;
    font(13, "bold");
    doc.text(`${index + 1}. ${section.title}`, MARGIN, y);
    doc.setFillColor(YELLOW);
    doc.rect(MARGIN, y + 1.8, 14, 0.9, "F");
    y += 8;
    for (const block of section.blocks) {
      switch (block.type) {
        case "paragraph":
          paragraph(block.text);
          y += 2;
          break;
        case "list":
          for (const item of block.items) paragraph(item, 9.5, 1, true);
          y += 2;
          break;
        case "code":
          code(block.lines);
          y += 2;
          break;
        case "flow":
          flow(block.steps);
          break;
        case "table":
          table(block);
          break;
      }
    }
  });

  // ---------- Rodapé com numeração ----------
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, FOOTER_Y - 4, PAGE_W - MARGIN, FOOTER_Y - 4);
    font(7.5, "normal", MUTED);
    doc.text(`DBA Hub · ${document.title}`, MARGIN, FOOTER_Y);
    doc.text(labels.page(page, pages), PAGE_W - MARGIN, FOOTER_Y, { align: "right" });
  }

  doc.save(pdfFileName(document.title, ""));
}
