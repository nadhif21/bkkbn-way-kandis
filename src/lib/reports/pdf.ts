import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { ReportDocument, ReportTable, SignatureInfo } from "./types";
import { createKbPdfReport } from "./kb-pdf";
import { createPpkbdPdfReport } from "./ppkbd-pdf";
import { isKbFormatReport, isPpkbdFormatReport } from "./kb-format";

const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const MARGIN = 28;
const FONT_SIZE = 7;
const LINE_HEIGHT = 9;
const CELL_PADDING = 2.5;

function sanitize(value: string | number, font: PDFFont) {
  const input = String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2713\u2714\u221A]/g, "v")
    .replace(/[\r\n\t]+/g, " ");
  let output = "";
  const supported = new Set(font.getCharacterSet());
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    output += supported.has(code) ? char : "?";
  }
  return output;
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  const pushLongWord = (word: string) => {
    let part = "";
    for (const char of word) {
      if (font.widthOfTextAtSize(part + char, size) > width && part) {
        lines.push(part);
        part = char;
      } else {
        part += char;
      }
    }
    return part;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = font.widthOfTextAtSize(word, size) > width ? pushLongWord(word) : word;
  }
  if (current || lines.length === 0) lines.push(current);
  return lines;
}

type Context = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  font: PDFFont;
  bold: PDFFont;
  pages: PDFPage[];
};

function newPage(context: Context) {
  context.page = context.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  context.pages.push(context.page);
  context.y = PAGE_HEIGHT - MARGIN;
}

function drawText(
  context: Context,
  text: string,
  x: number,
  y: number,
  options: { size?: number; bold?: boolean; align?: "left" | "center" | "right"; width?: number } = {},
) {
  const size = options.size ?? FONT_SIZE;
  const font = options.bold ? context.bold : context.font;
  const value = sanitize(text, font);
  let drawX = x;
  if (options.width && options.align === "center") {
    drawX = x + (options.width - font.widthOfTextAtSize(value, size)) / 2;
  } else if (options.width && options.align === "right") {
    drawX = x + options.width - font.widthOfTextAtSize(value, size);
  }
  context.page.drawText(value, { x: drawX, y, size, font, color: rgb(0.1, 0.1, 0.1) });
}

function columnWidths(table: ReportTable, available: number) {
  const total = table.columns.reduce((sum, column) => sum + column.width, 0);
  return table.columns.map((column) => (column.width / total) * available);
}

function drawRow(
  context: Context,
  cells: string[],
  widths: number[],
  aligns: ("left" | "center" | "right")[],
  header: boolean,
) {
  const font = header ? context.bold : context.font;
  const wrapped = cells.map((cell, index) =>
    wrap(sanitize(cell, font), font, FONT_SIZE, widths[index] - CELL_PADDING * 2),
  );
  const height = Math.max(...wrapped.map((lines) => lines.length)) * LINE_HEIGHT + CELL_PADDING * 2;

  if (context.y - height < MARGIN + 20) {
    newPage(context);
    return { redrawHeader: true, drawn: false, height };
  }

  let x = MARGIN;
  const top = context.y;
  cells.forEach((_, index) => {
    if (header) {
      context.page.drawRectangle({
        x,
        y: top - height,
        width: widths[index],
        height,
        color: rgb(0.85, 0.95, 0.95),
      });
    }
    context.page.drawRectangle({
      x,
      y: top - height,
      width: widths[index],
      height,
      borderColor: rgb(0.35, 0.35, 0.35),
      borderWidth: 0.4,
    });
    wrapped[index].forEach((line, lineIndex) => {
      drawText(context, line, x + CELL_PADDING, top - CELL_PADDING - LINE_HEIGHT * (lineIndex + 1) + 2, {
        bold: header,
        align: header ? "center" : aligns[index],
        width: widths[index] - CELL_PADDING * 2,
      });
    });
    x += widths[index];
  });
  context.y = top - height;
  return { redrawHeader: false, drawn: true, height };
}

function drawTable(context: Context, table: ReportTable, available: number) {
  const widths = columnWidths(table, available);
  const aligns = table.columns.map((column) => column.align ?? "left");
  const headerCells = table.columns.map((column) => column.label);

  if (table.title) {
    if (context.y < MARGIN + 60) newPage(context);
    drawText(context, table.title, MARGIN, context.y - 12, { size: 10, bold: true });
    context.y -= 20;
  }

  const header = () => drawRow(context, headerCells, widths, aligns, true);
  header();

  if (table.rows.length === 0) {
    drawRow(context, ["Tidak ada data", ...headerCells.slice(1).map(() => "")], widths, aligns, false);
  }

  for (const row of table.rows) {
    const cells = headerCells.map((_, index) => String(row[index] ?? ""));
    const result = drawRow(context, cells, widths, aligns, false);
    if (!result.drawn) {
      header();
      drawRow(context, cells, widths, aligns, false);
    }
  }
  context.y -= 14;
}

async function embedSignature(doc: PDFDocument, signature: SignatureInfo): Promise<PDFImage | null> {
  if (!signature.image) return null;
  try {
    return signature.image.format === "png"
      ? await doc.embedPng(signature.image.bytes)
      : await doc.embedJpg(signature.image.bytes);
  } catch {
    return null;
  }
}

export async function createPdfReport(report: ReportDocument): Promise<Uint8Array> {
  if (isPpkbdFormatReport(report)) return createPpkbdPdfReport(report);
  if (isKbFormatReport(report)) return createKbPdfReport(report);

  const doc = await PDFDocument.create();
  doc.setTitle(`${report.title} - ${report.period}`);
  doc.setCreator("Sistem Informasi BKKBN Kelurahan Way Kandis");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const context: Context = { doc, page: null as unknown as PDFPage, y: 0, font, bold, pages: [] };
  newPage(context);

  const available = PAGE_WIDTH - MARGIN * 2;

  drawText(context, report.title, MARGIN, context.y - 14, { size: 14, bold: true, align: "center", width: available });
  context.y -= 30;

  const regionLines = [
    `Provinsi: ${report.region.province}      Kabupaten/Kota: ${report.region.city}`,
    `Kecamatan: ${report.region.district}      Kelurahan: ${report.region.village}`,
    [
      report.region.environment ? `Lingkungan: ${report.region.environment}` : "",
      report.region.rt ? `RT: ${report.region.rt}` : "",
      report.period ? `Periode: ${report.period}` : "",
    ]
      .filter(Boolean)
      .join("      "),
    report.filters.join("      "),
  ];
  for (const line of regionLines) {
    drawText(context, line, MARGIN, context.y - 9, { size: 9, align: "center", width: available });
    context.y -= 13;
  }
  context.y -= 8;

  for (const table of report.tables) drawTable(context, table, available);

  for (const table of report.summary) {
    const summaryWidth = Math.min(available, table.columns.reduce((sum, column) => sum + column.width, 0) * 1.1);
    drawTable(context, table, summaryWidth);
  }

  const signatureBlockHeight = 130;
  if (context.y - signatureBlockHeight < MARGIN) newPage(context);
  const blockTop = context.y - 10;
  const slotWidth = available / Math.max(1, report.signatures.length);

  for (const [index, signature] of report.signatures.entries()) {
    const x = MARGIN + slotWidth * index;
    drawText(context, signature.position, x, blockTop - 12, { size: 9, align: "center", width: slotWidth });
    const image = await embedSignature(doc, signature);
    if (image) {
      const scale = Math.min(120 / image.width, 55 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      context.page.drawImage(image, {
        x: x + (slotWidth - width) / 2,
        y: blockTop - 28 - 55 + (55 - height) / 2,
        width,
        height,
      });
    }
    drawText(
      context,
      signature.name ? signature.name : "................................",
      x,
      blockTop - 100,
      { size: 9, bold: true, align: "center", width: slotWidth },
    );
    context.page.drawLine({
      start: { x: x + slotWidth / 2 - 70, y: blockTop - 104 },
      end: { x: x + slotWidth / 2 + 70, y: blockTop - 104 },
      thickness: 0.5,
      color: rgb(0.2, 0.2, 0.2),
    });
  }

  context.pages.forEach((page, index) => {
    const label = `Halaman ${index + 1} dari ${context.pages.length}`;
    page.drawText(label, {
      x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(label, 7),
      y: 14,
      size: 7,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  });

  return doc.save();
}
