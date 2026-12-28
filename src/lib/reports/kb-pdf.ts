import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { ReportDocument, SignatureInfo } from "./types";
import {
  KB_COLUMN_EDGES,
  KB_MONTH_LABELS,
  KB_PAGE_HEIGHT,
  KB_PAGE_WIDTH,
  KB_REGION_LABELS,
  kbRowCells,
  kbSignatureLabel,
  kbSignatureName,
} from "./kb-format";

const BLACK = rgb(0, 0, 0);
const LINE = 0.5;
const FONT_SIZE = 5.7;
const ROW_HEIGHT = 9.76;
const HEADER_HEIGHT = 18.2;
const BOTTOM_LIMIT = 36;

function clean(value: string, font: PDFFont) {
  const input = String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\r\n\t]+/g, " ");
  const supported = new Set(font.getCharacterSet());
  let output = "";
  for (const char of input) {
    if (char === "✓") {
      output += char;
      continue;
    }
    output += supported.has(char.codePointAt(0) ?? 0) ? char : "?";
  }
  return output;
}

function fit(value: string, font: PDFFont, size: number, width: number) {
  let text = clean(value, font);
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  while (text.length > 1 && font.widthOfTextAtSize(`${text}...`, size) > width) text = text.slice(0, -1);
  return `${text}...`;
}

type Drawer = {
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
};

function topToY(top: number) {
  return KB_PAGE_HEIGHT - top;
}

function textAt(
  drawer: Drawer,
  value: string,
  x: number,
  top: number,
  options: { size?: number; bold?: boolean; align?: "left" | "center" | "right"; width?: number } = {},
) {
  const size = options.size ?? FONT_SIZE;
  const font = options.bold ? drawer.bold : drawer.font;
  if (value === "✓") {
    const cx = options.width ? x + options.width / 2 : x;
    const base = topToY(top) - size * 0.75;
    drawer.page.drawLine({
      start: { x: cx - 2.2, y: base + 1.6 },
      end: { x: cx - 0.6, y: base },
      thickness: 0.7,
      color: BLACK,
    });
    drawer.page.drawLine({
      start: { x: cx - 0.6, y: base },
      end: { x: cx + 2.4, y: base + 4 },
      thickness: 0.7,
      color: BLACK,
    });
    return;
  }
  const text = options.width ? fit(value, font, size, options.width - 2) : clean(value, font);
  const textWidth = font.widthOfTextAtSize(text, size);
  let drawX = x;
  if (options.width && options.align === "center") drawX = x + (options.width - textWidth) / 2;
  if (options.width && options.align === "right") drawX = x + options.width - textWidth - 2;
  if (!options.width && options.align === "center") drawX = x - textWidth / 2;
  drawer.page.drawText(text, { x: drawX, y: topToY(top) - size, size, font, color: BLACK });
}

function line(page: PDFPage, x1: number, top1: number, x2: number, top2: number) {
  page.drawLine({
    start: { x: x1, y: topToY(top1) },
    end: { x: x2, y: topToY(top2) },
    thickness: LINE,
    color: BLACK,
  });
}

function cellBorder(page: PDFPage, left: number, right: number, top: number, bottom: number) {
  page.drawRectangle({
    x: left,
    y: topToY(bottom),
    width: right - left,
    height: bottom - top,
    borderColor: BLACK,
    borderWidth: LINE,
  });
}

const edges = KB_COLUMN_EDGES;
const left = edges[0];
const right = edges[edges.length - 1];

function drawColumnHeader(drawer: Drawer, top: number) {
  const middle = top + HEADER_HEIGHT / 2;
  const bottom = top + HEADER_HEIGHT;
  const page = drawer.page;

  cellBorder(page, edges[0], edges[1], top, bottom);
  cellBorder(page, edges[1], edges[3], top, middle);
  cellBorder(page, edges[1], edges[2], middle, bottom);
  cellBorder(page, edges[2], edges[3], middle, bottom);
  cellBorder(page, edges[3], edges[4], top, bottom);
  cellBorder(page, edges[4], edges[7], top, middle);
  for (let index = 4; index < 7; index += 1) cellBorder(page, edges[index], edges[index + 1], middle, bottom);
  cellBorder(page, edges[7], edges[19], top, middle);
  for (let index = 7; index < 19; index += 1) cellBorder(page, edges[index], edges[index + 1], middle, bottom);
  for (let index = 19; index < 22; index += 1) cellBorder(page, edges[index], edges[index + 1], top, bottom);

  const headerText = (value: string, from: number, to: number, rowTop: number, rowBottom: number) => {
    const width = edges[to] - edges[from];
    const available = width - 2;
    let size = FONT_SIZE;
    const words = value.split(" ");
    let lines = [value];
    while (size > 3.6 && drawer.bold.widthOfTextAtSize(value, size) > available) {
      if (words.length > 1) {
        const wrapped: string[] = [];
        let current = "";
        for (const word of words) {
          const next = current ? `${current} ${word}` : word;
          if (current && drawer.bold.widthOfTextAtSize(next, size) > available) {
            wrapped.push(current);
            current = word;
          } else {
            current = next;
          }
        }
        if (current) wrapped.push(current);
        lines = wrapped;
        const lineHeight = size * 1.12;
        const fitsWidth = lines.every((lineText) => drawer.bold.widthOfTextAtSize(lineText, size) <= available);
        const fitsHeight = lines.length * lineHeight <= rowBottom - rowTop;
        if (fitsWidth && fitsHeight) break;
      }
      size -= 0.2;
      lines = [value];
    }
    const lineHeight = size * 1.12;
    const blockHeight = lines.length * lineHeight;
    const start = rowTop + Math.max(0, (rowBottom - rowTop - blockHeight) / 2);
    lines.forEach((lineText, index) => {
      textAt(drawer, lineText, edges[from], start + index * lineHeight + (lineHeight - size) / 2, {
        size,
        bold: true,
        align: "center",
        width,
      });
    });
  };

  headerText("NO", 0, 1, top, bottom);
  headerText("NAMA", 1, 3, top, middle);
  headerText("SUAMI", 1, 2, middle, bottom);
  headerText("ISTRI", 2, 3, middle, bottom);
  headerText("PUS", 3, 4, top, bottom);
  headerText("KELOMPOK UMUR PUS", 4, 7, top, middle);
  headerText("<20 TH", 4, 5, middle, bottom);
  headerText("20-30 TH", 5, 6, middle, bottom);
  headerText("> 30 TH", 6, 7, middle, bottom);
  headerText("KESERTAAN KB/BULAN", 7, 19, top, middle);
  KB_MONTH_LABELS.forEach((label, index) => headerText(label, 7 + index, 8 + index, middle, bottom));
  headerText("ALASAN TIDAK KB", 19, 20, top, bottom);
  headerText("PENYULUHAN", 20, 21, top, bottom);
  headerText("KETERANGAN", 21, 22, top, bottom);

  return bottom;
}

function drawDataRow(drawer: Drawer, cells: string[], top: number) {
  const bottom = top + ROW_HEIGHT;
  for (let index = 0; index < 22; index += 1) {
    cellBorder(drawer.page, edges[index], edges[index + 1], top, bottom);
    const centered = index === 0 || index >= 3;
    const value = cells[index] ?? "";
    if (!value) continue;
    const width = edges[index + 1] - edges[index];
    textAt(drawer, value, centered ? edges[index] : edges[index] + 2, top + (ROW_HEIGHT - FONT_SIZE) / 2, {
      align: centered ? "center" : "left",
      width: centered ? width : width - 3,
    });
  }
  return bottom;
}

async function loadLogo(doc: PDFDocument): Promise<PDFImage | null> {
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", "logo-bandar-lampung.png"));
    return await doc.embedPng(bytes);
  } catch {
    return null;
  }
}

async function embedSignature(doc: PDFDocument, signature: SignatureInfo) {
  if (!signature.image) return null;
  try {
    return signature.image.format === "png"
      ? await doc.embedPng(signature.image.bytes)
      : await doc.embedJpg(signature.image.bytes);
  } catch {
    return null;
  }
}

export async function createKbPdfReport(report: ReportDocument): Promise<Uint8Array> {
  const format = report.kbFormat;
  if (!format) throw new Error("Format laporan kesertaan KB tidak tersedia.");

  const doc = await PDFDocument.create();
  doc.setTitle(report.title);
  doc.setCreator("Sistem Informasi BKKBN Kelurahan Way Kandis");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await loadLogo(doc);

  let page = doc.addPage([KB_PAGE_WIDTH, KB_PAGE_HEIGHT]);
  let drawer: Drawer = { page, font, bold };

  if (logo) {
    const height = 57;
    const width = (logo.width / logo.height) * height;
    page.drawImage(logo, { x: 67, y: topToY(54 + height), width, height });
  }
  textAt(drawer, report.title, KB_PAGE_WIDTH / 2, 72, { size: 20, bold: true, align: "center" });

  KB_REGION_LABELS.forEach(([label, key], index) => {
    const top = 116 + index * 9.2;
    const value = report.region[key];
    textAt(drawer, label, 52, top, { size: 5.7 });
    textAt(drawer, value ? `: ${value}` : key === "environment" ? "" : ":", 108, top, { size: 5.7 });
  });

  let y = drawColumnHeader(drawer, 177);

  for (const row of format.rows) {
    if (y + ROW_HEIGHT > KB_PAGE_HEIGHT - BOTTOM_LIMIT) {
      page = doc.addPage([KB_PAGE_WIDTH, KB_PAGE_HEIGHT]);
      drawer = { page, font, bold };
      y = 28;
    }
    y = drawDataRow(drawer, kbRowCells(row), y);
  }

  if (format.rows.length === 0) {
    y = drawDataRow(drawer, ["", "Tidak ada data"], y);
  }

  const summaryHeight = format.summary.length * ROW_HEIGHT;
  const signatureHeight = 105;
  if (y + summaryHeight + signatureHeight > KB_PAGE_HEIGHT - 20) {
    page = doc.addPage([KB_PAGE_WIDTH, KB_PAGE_HEIGHT]);
    drawer = { page, font, bold };
    y = 28;
  }

  const summaryTop = y;
  const summaryBottom = summaryTop + summaryHeight;
  cellBorder(page, left, edges[4], summaryTop, summaryBottom);
  textAt(drawer, "Jumlah", left, summaryTop + (summaryHeight - 5.7) / 2, {
    align: "center",
    width: edges[4] - left,
  });

  format.summary.forEach((item, index) => {
    const top = summaryTop + index * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;
    cellBorder(page, edges[4], edges[7], top, bottom);
    textAt(drawer, item.label, edges[4] + 2, top + (ROW_HEIGHT - FONT_SIZE) / 2, {
      width: edges[7] - edges[4] - 3,
    });
    item.counts.forEach((count, monthIndex) => {
      const column = 7 + monthIndex;
      cellBorder(page, edges[column], edges[column + 1], top, bottom);
      if (count !== "") {
        textAt(drawer, String(count), edges[column], top + (ROW_HEIGHT - FONT_SIZE) / 2, {
          align: "center",
          width: edges[column + 1] - edges[column],
        });
      }
    });
    cellBorder(page, edges[19], right, top, bottom);
    if (item.legend) {
      textAt(drawer, item.legend, edges[19] + 2, top + (ROW_HEIGHT - FONT_SIZE) / 2, {
        width: right - edges[19] - 3,
      });
    }
  });
  line(page, edges[4], summaryTop, edges[4], summaryBottom);

  const signatureTop = summaryBottom + 10;
  const slots = [
    { signature: report.signatures.find((item) => item.signerType === "kader_sub_ppkbd"), center: 190 },
    { signature: report.signatures.find((item) => item.signerType === "plkb"), center: 615 },
  ];
  for (const slot of slots) {
    const signature = slot.signature ?? {
      signerType: slot.center < 400 ? ("kader_sub_ppkbd" as const) : ("plkb" as const),
      name: "",
      position: "",
    };
    textAt(drawer, kbSignatureLabel(signature.signerType, signature.position), slot.center, signatureTop, {
      align: "center",
    });
    const image = await embedSignature(doc, signature);
    if (image) {
      const width = signature.signerType === "plkb" ? 50 : 92;
      const height = signature.signerType === "plkb" ? 92 : 123;
      const imageTop = signature.signerType === "plkb" ? signatureTop - 8 : signatureTop - 20;
      page.drawImage(image, {
        x: slot.center - width / 2,
        y: topToY(imageTop + height),
        width,
        height,
      });
    }
    textAt(drawer, kbSignatureName(signature.signerType, signature.name), slot.center, signatureTop + 45, {
      align: "center",
    });
    if (signature.nip) {
      textAt(drawer, `NIP. ${signature.nip}`, slot.center, signatureTop + 54, { align: "center" });
    }
  }

  return doc.save();
}
