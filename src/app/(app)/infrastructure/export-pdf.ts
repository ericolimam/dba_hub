import { jsPDF } from "jspdf";
import { imageUrl } from "@/lib/api-client";
import { pdfFileName } from "@/lib/pdf-file-name";
import { initials } from "@/lib/session-user";
import {
  dbmsLabel,
  hasBackup,
  hostedCount,
  readableOn,
  type InfrastructureEnvironment,
  type InfrastructureMap,
  type InfrastructureServer,
} from "./types";

/** Textos já traduzidos (o PDF é gerado no idioma da interface). */
export interface PdfLabels {
  module: string;
  /** "Serviço" ou "Aplicação". */
  kind: string;
  summary: string;
  generated: string;
  os: string;
  dbms: string;
  backup: string;
  hosted: (count: number) => string;
  serversCount: (count: number) => string;
  empty: string;
  continued: string;
  page: (page: number, pages: number) => string;
  more: (count: number) => string;
}

// A4 horizontal, em mm
const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 12;
const FOOTER_H = 10;
/** Servidores lado a lado (de um ambiente ou de vários ambientes pequenos na mesma faixa). */
const COLUMNS = 3;
/** Em cada bloco de ambiente: linha de metro a 3,5 mm da esquerda e cartões a 9 mm. */
const LINE_OFFSET = 3.5;
const CARDS_OFFSET = 9;
/** Entre cartões do mesmo ambiente e entre ambientes da mesma faixa. */
const GAP = 4;
const BLOCK_GAP = 6;
const CONTENT_W = PAGE_W - 2 * MARGIN;
// Cabem COLUMNS ambientes de um servidor lado a lado (o caso mais apertado)
const CARD_W = (CONTENT_W - COLUMNS * CARDS_OFFSET - (COLUMNS - 1) * BLOCK_GAP) / COLUMNS;
const LABEL_H = 7;
const PAD = 3;
const LOGO = 3.6;
const MAX_HOSTED_LINES = 6;
/** Ilustração do servidor (desenho de 64 × 80 unidades, como no SVG do diagrama). */
const ICON_SCALE = 0.19;
const ICON_W = 64 * ICON_SCALE;
const ICON_H = 80 * ICON_SCALE;
const ICON_GAP = 2.5;
/** Etiqueta "Backup" por baixo da ilustração. */
const BACKUP_H = 4;
const BACKUP_GAP = 1.5;

const BLACK = "#141414";
const YELLOW = "#ffdd00";
const MUTED = "#6b6b6b";
const BORDER = "#d4d4d4";
const AMBER = "#d97706";

/** Converte o logótipo (qualquer formato que o browser mostre, incl. SVG e WebP) num PNG. */
async function loadLogo(id: string): Promise<string | null> {
  const src = imageUrl(id);
  if (!src) return null;
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const size = 96;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const ratio = Math.min(size / (image.naturalWidth || size), size / (image.naturalHeight || size));
    const width = (image.naturalWidth || size) * ratio;
    const height = (image.naturalHeight || size) * ratio;
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

async function loadLogos(map: InfrastructureMap) {
  const ids = new Set<string>();
  for (const environment of map.environments) {
    for (const server of environment.servers) {
      if (server.operatingSystem.logoId) ids.add(server.operatingSystem.logoId);
      for (const database of server.databases) if (database.dbms.logoId) ids.add(database.dbms.logoId);
    }
  }
  const entries = await Promise.all([...ids].map(async (id) => [id, await loadLogo(id)] as const));
  return new Map(entries);
}

/**
 * Agrupa ambientes em faixas (pela ordem): ambientes pequenos partilham a faixa enquanto houver
 * lugares (até `columns` servidores); um ambiente com mais servidores ocupa a faixa sozinho, em várias filas.
 * Recebe o número de servidores de cada ambiente e devolve os índices de cada faixa.
 */
export function planBands(sizes: number[], columns = COLUMNS): number[][] {
  const bands: number[][] = [];
  let current: number[] = [];
  let used = 0;
  sizes.forEach((size, index) => {
    if (size > columns || used + size > columns) {
      if (current.length) bands.push(current);
      current = [];
      used = 0;
    }
    if (size > columns) {
      bands.push([index]);
      return;
    }
    current.push(index);
    used += size;
  });
  if (current.length) bands.push(current);
  return bands;
}

export { pdfFileName };

/** Gera e descarrega o PDF do diagrama de infraestrutura. */
export async function exportInfrastructurePdf(map: InfrastructureMap, labels: PdfLabels) {
  const logos = await loadLogos(map);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setProperties({ title: `${labels.module} · ${map.subject.name}`, creator: "DBA Hub" });

  /** Corta o texto com reticências para caber na largura. */
  const fit = (text: string, width: number) => {
    if (doc.getTextWidth(text) <= width) return text;
    let end = text.length;
    while (end > 0 && doc.getTextWidth(`${text.slice(0, end)}…`) > width) end -= 1;
    return `${text.slice(0, end)}…`;
  };

  const font = (size: number, style: "normal" | "bold" = "normal", color = BLACK, family = "helvetica") => {
    doc.setFont(family, style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  };

  const logo = (x: number, y: number, id: string | null, name: string) => {
    const data = id ? logos.get(id) : null;
    if (data) {
      doc.addImage(data, "PNG", x, y, LOGO, LOGO);
      return;
    }
    doc.setDrawColor(BORDER);
    doc.setFillColor("#ffffff");
    doc.roundedRect(x, y, LOGO, LOGO, 0.6, 0.6, "FD");
    font(4.5, "bold", MUTED);
    doc.text(initials(name), x + LOGO / 2, y + LOGO / 2 + 0.8, { align: "center" });
  };

  /** Servidor de base de dados (mesma geometria de DatabaseServerIllustration). */
  const serverIcon = (x: number, y: number, accent: string) => {
    const u = (value: number) => value * ICON_SCALE;
    // Bastidor
    doc.setLineWidth(u(1.5));
    doc.setDrawColor("#52525b");
    doc.setFillColor("#26272b");
    doc.roundedRect(x + u(6), y + u(2), u(44), u(72), u(6), u(6), "FD");
    doc.setFillColor("#3f3f46");
    doc.roundedRect(x + u(9), y + u(5), u(38), u(3), u(1.5), u(1.5), "F");
    for (const top of [12, 29, 46]) {
      doc.setFillColor("#3a3b41");
      doc.roundedRect(x + u(11), y + u(top), u(34), u(13), u(2.5), u(2.5), "F");
      doc.setDrawColor("#5b5d65");
      doc.setLineWidth(u(1.2));
      for (const offset of [3.5, 6.5, 9.5]) doc.line(x + u(15), y + u(top + offset), x + u(29), y + u(top + offset));
      doc.setFillColor(accent);
      doc.circle(x + u(39), y + u(top + 6.5), u(2.3), "F");
      doc.setFillColor("#a1a1aa");
      doc.circle(x + u(33.5), y + u(top + 6.5), u(1.1), "F");
    }
    doc.setDrawColor("#71717a");
    doc.circle(x + u(28), y + u(67), u(2.2), "S");
    // Cilindro de base de dados
    doc.setDrawColor(BLACK);
    doc.setFillColor(YELLOW);
    doc.setLineWidth(u(1.5));
    doc.ellipse(x + u(50), y + u(66), u(11), u(4), "FD");
    doc.rect(x + u(39), y + u(51), u(22), u(15), "F");
    doc.line(x + u(39), y + u(51), x + u(39), y + u(66));
    doc.line(x + u(61), y + u(51), x + u(61), y + u(66));
    doc.setFillColor("#fff2a1");
    doc.ellipse(x + u(50), y + u(51), u(11), u(4), "FD");
  };

  /** Ícone de backup (cilindro com seta circular, como DatabaseBackupIcon) e o texto, centrados em cx. */
  const backupBadge = (cx: number, top: number) => {
    font(6, "bold");
    const textWidth = doc.getTextWidth(labels.backup);
    const glyph = 2.4;
    const width = 1.2 + glyph + 0.8 + textWidth + 1.2;
    const left = cx - width / 2;
    doc.setDrawColor(BORDER);
    doc.setFillColor("#f4f4f5");
    doc.setLineWidth(0.2);
    doc.roundedRect(left, top, width, BACKUP_H, 0.8, 0.8, "FD");
    // Cilindro
    const gx = left + 1.2;
    const gy = top + (BACKUP_H - glyph) / 2;
    doc.setDrawColor(AMBER);
    doc.setLineWidth(0.25);
    doc.ellipse(gx + glyph * 0.4, gy + 0.35, glyph * 0.4, 0.3, "S");
    doc.line(gx, gy + 0.35, gx, gy + glyph - 0.35);
    doc.line(gx + glyph * 0.8, gy + 0.35, gx + glyph * 0.8, gy + glyph * 0.5);
    doc.lines([[0, 0.35, glyph * 0.8, 0.35, glyph * 0.8, 0]], gx, gy + glyph - 0.35, [1, 1], "S", false);
    // Seta circular (canto inferior direito)
    doc.circle(gx + glyph * 0.85, gy + glyph * 0.8, glyph * 0.3, "S");
    font(6, "bold", BLACK);
    doc.text(labels.backup, gx + glyph + 0.8, top + BACKUP_H / 2 + 0.75);
  };

  // ---------- Cabeçalho (1.ª página: completo; seguintes: compacto) ----------
  const header = (full: boolean) => {
    const height = full ? 22 : 11;
    doc.setFillColor(BLACK);
    doc.rect(0, 0, PAGE_W, height, "F");
    doc.setFillColor(YELLOW);
    doc.rect(0, 0, 2, height, "F");
    if (full) {
      font(8, "normal", YELLOW);
      doc.text(`${labels.module} · ${labels.kind}`.toUpperCase(), MARGIN, 8);
      font(16, "bold", "#ffffff");
      doc.text(fit(map.subject.name, PAGE_W - 2 * MARGIN - 70), MARGIN, 16);
      font(8, "normal", "#d0d0d0");
      doc.text("DBA Hub", PAGE_W - MARGIN, 8, { align: "right" });
      doc.text(labels.generated, PAGE_W - MARGIN, 16, { align: "right" });
      font(9, "normal", MUTED);
      doc.text(labels.summary, MARGIN, 29);
      return 35;
    }
    font(9, "bold", "#ffffff");
    doc.text(`${labels.module} · ${map.subject.name}`, MARGIN, 7.2);
    return 17;
  };

  // ---------- Cartão de um servidor ----------
  /** Nomes das bases separados por vírgulas, nome a nome; no máximo MAX_HOSTED_LINES linhas e "(+N)". */
  const hostedLines = (server: InfrastructureServer) => {
    font(7, "normal");
    const width = CARD_W - 2 * PAD - ICON_W - ICON_GAP;
    const names = server.databases.flatMap((database) => database.hostedDatabases.map((entry) => entry.name));
    const lines: string[] = [];
    let current = "";
    for (const [index, name] of names.entries()) {
      const candidate = current ? `${current}, ${name}` : name;
      if (doc.getTextWidth(candidate) <= width || !current) {
        // Um nome sozinho mais largo do que o cartão é cortado com reticências
        current = current ? candidate : fit(name, width);
        continue;
      }
      if (lines.length === MAX_HOSTED_LINES - 1) {
        const more = ` ${labels.more(names.length - index)}`;
        lines.push(fit(current, width - doc.getTextWidth(more)) + more);
        return lines;
      }
      lines.push(`${current},`);
      current = fit(name, width);
    }
    if (current) lines.push(current);
    return lines;
  };

  const cardHeight = (server: InfrastructureServer) =>
    Math.max(
      PAD + 4.5 + 4 + 2 + 5 + server.databases.length * 5 + 2 + 4 + hostedLines(server).length * 3.2 + PAD,
      PAD + ICON_H + (hasBackup(server) ? BACKUP_GAP + BACKUP_H : 0) + PAD,
    );

  const card = (server: InfrastructureServer, x: number, y: number, height: number, color: string) => {
    doc.setDrawColor(BORDER);
    doc.setFillColor("#ffffff");
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, CARD_W, height, 1.5, 1.5, "FD");
    doc.setFillColor(color);
    doc.rect(x, y + 0.6, 1.1, height - 1.2, "F");

    serverIcon(x + PAD + 0.6, y + PAD, color);
    if (hasBackup(server)) backupBadge(x + PAD + 0.6 + ICON_W / 2, y + PAD + ICON_H + BACKUP_GAP);
    const left = x + PAD + 0.6 + ICON_W + ICON_GAP;
    const width = CARD_W - 2 * PAD - 0.6 - ICON_W - ICON_GAP;
    let cy = y + PAD + 3.2;
    font(10, "bold");
    const infra = server.infraType === "CLOUD" ? "Cloud" : "On-premises";
    doc.text(fit(server.name, width - 20), left, cy);
    font(7, "normal", MUTED);
    doc.text(infra, x + CARD_W - PAD, cy, { align: "right" });

    cy += 4;
    font(8, "normal", MUTED, "courier");
    doc.text(server.ipAddress, left, cy);

    cy += 2;
    const labelWidth = 8.5;
    const value = left + labelWidth;
    cy += 1;
    font(7, "normal", MUTED);
    doc.text(labels.os, left, cy + 2.6);
    logo(value, cy, server.operatingSystem.logoId, server.operatingSystem.name);
    font(8, "normal");
    doc.text(
      fit(`${server.operatingSystem.name} ${server.operatingSystem.version}`, width - labelWidth - LOGO - 1.5),
      value + LOGO + 1.5,
      cy + 2.6,
    );
    cy += 5;
    font(7, "normal", MUTED);
    doc.text(labels.dbms, left, cy + 2.6);
    for (const database of server.databases) {
      logo(value, cy, database.dbms.logoId, database.dbms.name);
      font(8, "normal");
      const text = fit(`${dbmsLabel(database)} · ${database.name}`, width - labelWidth - LOGO - 1.5);
      doc.text(text, value + LOGO + 1.5, cy + 2.6);
      cy += 5;
    }

    cy += 1;
    doc.setDrawColor("#e5e5e5");
    doc.line(left, cy, x + CARD_W - PAD, cy);
    cy += 3.4;
    const count = hostedCount(server);
    font(7, "bold", count ? BLACK : MUTED);
    doc.text(labels.hosted(count), left, cy);
    font(7, "normal", "#333333");
    for (const line of hostedLines(server)) {
      cy += 3.2;
      doc.text(line, left, cy);
    }
  };

  // ---------- Corpo ----------
  let y = header(true);
  const bottom = PAGE_H - MARGIN - FOOTER_H + 4;

  if (map.environments.length === 0) {
    font(10, "normal", MUTED);
    doc.text(labels.empty, MARGIN, y + 6);
  }

  const blockWidth = (slots: number) => CARDS_OFFSET + slots * CARD_W + (slots - 1) * GAP;
  const rowHeight = (servers: InfrastructureServer[]) => Math.max(...servers.map(cardHeight));

  /** Rótulo do ambiente (na sua cor), cortado à largura do bloco. */
  const label = (environment: InfrastructureEnvironment, x: number, top: number, maxWidth: number, continued = false) => {
    const name = `${environment.name}${continued ? ` (${labels.continued})` : ""}`;
    font(9.5, "bold", readableOn(environment.color));
    const text = fit(`${name}  ·  ${labels.serversCount(environment.servers.length)}`, maxWidth - 6);
    doc.setFillColor(environment.color);
    doc.roundedRect(x, top, doc.getTextWidth(text) + 6, LABEL_H, 1.2, 1.2, "F");
    doc.text(text, x + 3, top + 4.8);
  };

  /** Uma fila de cartões: troço da linha desde `lineFrom`, estação e ligação ao primeiro cartão. Devolve onde a linha continua. */
  const row = (
    environment: InfrastructureEnvironment,
    servers: InfrastructureServer[],
    x: number,
    top: number,
    height: number,
    lineFrom: number,
  ) => {
    const lineX = x + LINE_OFFSET;
    const station = top + 5;
    doc.setDrawColor(environment.color);
    doc.setLineWidth(1.2);
    doc.line(lineX, lineFrom, lineX, station);
    doc.setLineWidth(0.6);
    doc.line(lineX, station, x + CARDS_OFFSET, station);
    doc.setFillColor("#ffffff");
    doc.setLineWidth(0.9);
    doc.circle(lineX, station, 1.5, "FD");
    servers.forEach((server, column) =>
      card(server, x + CARDS_OFFSET + column * (CARD_W + GAP), top, height, environment.color),
    );
    return station + 1.5;
  };

  const newPage = () => {
    doc.addPage();
    y = header(false);
  };

  for (const band of planBands(map.environments.map((environment) => environment.servers.length))) {
    const environments = band.map((index) => map.environments[index]!);
    const [first] = environments;

    if (environments.length === 1 && first && first.servers.length > COLUMNS) {
      // Ambiente grande: largura toda, em várias filas (continua na página seguinte se for preciso)
      const rows: InfrastructureServer[][] = [];
      for (let index = 0; index < first.servers.length; index += COLUMNS) {
        rows.push(first.servers.slice(index, index + COLUMNS));
      }
      if (y + LABEL_H + 4 + rowHeight(rows[0]!) > bottom) newPage();
      label(first, MARGIN, y, CONTENT_W);
      y += LABEL_H;
      let lineFrom = y;
      for (const servers of rows) {
        const height = rowHeight(servers);
        if (y + 4 + height > bottom) {
          newPage();
          label(first, MARGIN, y, CONTENT_W, true);
          y += LABEL_H;
          lineFrom = y;
        }
        y += 4;
        lineFrom = row(first, servers, MARGIN, y, height, lineFrom);
        y += height;
      }
    } else {
      // Faixa com um ou mais ambientes pequenos, lado a lado (cartões com a mesma altura)
      const height = Math.max(...environments.flatMap((environment) => environment.servers.map(cardHeight)));
      if (y + LABEL_H + 4 + height > bottom) newPage();
      let x = MARGIN;
      for (const environment of environments) {
        const width = blockWidth(environment.servers.length);
        label(environment, x, y, width);
        row(environment, environment.servers, x, y + LABEL_H + 4, height, y + LABEL_H);
        x += width + BLOCK_GAP;
      }
      y += LABEL_H + 4 + height;
    }
    y += 7;
  }

  // ---------- Rodapé em todas as páginas ----------
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, PAGE_H - MARGIN + 1, PAGE_W - MARGIN, PAGE_H - MARGIN + 1);
    font(7, "normal", MUTED);
    doc.text(`DBA Hub · ${labels.module} · ${map.subject.name}`, MARGIN, PAGE_H - MARGIN + 5);
    doc.text(labels.page(page, pages), PAGE_W - MARGIN, PAGE_H - MARGIN + 5, { align: "right" });
  }

  doc.save(pdfFileName(labels.module, map.subject.name));
}
