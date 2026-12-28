/** Nome do ficheiro PDF: "infraestrutura-vendas-2026-12-19.pdf" (sem acentos nem símbolos). */
export function pdfFileName(module: string, subject: string, date = new Date()) {
  return exportFileName(module, subject, "pdf", date);
}

/** Nome de um ficheiro exportado: "bancos-de-dados-bases-de-dados-2026-12-28.xlsx" (sem acentos nem símbolos). */
export function exportFileName(module: string, subject: string, extension: string, date = new Date()) {
  const slug = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return `${[slug(module), slug(subject), day].filter(Boolean).join("-")}.${extension}`;
}
