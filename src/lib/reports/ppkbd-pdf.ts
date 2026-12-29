import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { ReportDocument, SignatureInfo } from "./types";
import {
  PPKBD_COLUMN_EDGES,
  PPKBD_METHOD_LABELS,
  PPKBD_REASON_LABELS,
  kbSignatureName,
  ppkbdRowCells,
  ppkbdNameRow,
  ppkbdSignatureLabel,
} from "./kb-format";

const PAGE_WIDTH = 792;
const PAGE_HEIGHT = 612;
const BLACK = rgb(0, 0, 0);
const FONT_SIZE = 7;
const HEADER_TOP = 184;
const HEADER_HEIGHT = 30;
const ROW_HEIGHT = 14;

function topToY(top: number) {
  return PAGE_HEIGHT - top;
}

function clean(value: string | number, font: PDFFont) {
  const input = String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\r\n\t]+/g, " ");
  const supported = new Set(font.getCharacterSet());
  let output = "";
  for (const char of input) output += supported.has(char.codePointAt(0) ?? 0) ? char : "?";
  return output;
}

function drawText(
  page: PDFPage,
  font: PDFFont,
  value: string | number,
  x: number,
  top: number,
  options: { size?: number; align?: "left" | "center"; width?: number } = {},
) {
  const size = options.size ?? FONT_SIZE;
  const text = clean(value, font);
  if (!text) return;
  const width = font.widthOfTextAtSize(text, size);
  let drawX = x;
  if (options.align === "center") {
    drawX = options.width ? x + (options.width - width) / 2 : x - width / 2;
  }
  page.drawText(text, { x: drawX, y: topToY(top) - size, size, font, color: BLACK });
}

function border(page: PDFPage, left: number, right: number, top: number, bottom: number) {
  page.drawRectangle({
    x: left,
    y: topToY(bottom),
    width: right - left,
    height: bottom - top,
    borderColor: BLACK,
    borderWidth: 0.5,
  });
}

function wrappedLines(value: string, font: PDFFont, size: number, width: number) {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= width || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function headerText(page: PDFPage, bold: PDFFont, value: string, from: number, to: number, top: number, bottom: number) {
  const edges = PPKBD_COLUMN_EDGES;
  const width = edges[to] - edges[from] - 4;
  let size = FONT_SIZE;
  let lines = wrappedLines(value, bold, size, width);
  while (size > 4.5 && (lines.some((line) => bold.widthOfTextAtSize(line, size) > width) || lines.length * size * 1.15 > bottom - top)) {
    size -= 0.25;
    lines = wrappedLines(value, bold, size, width);
  }
  const lineHeight = size * 1.15;
  const start = top + Math.max(0, (bottom - top - lines.length * lineHeight) / 2);
  lines.forEach((line, index) => {
    drawText(page, bold, line, edges[from], start + index * lineHeight + (lineHeight - size) / 2, {
      size,
      align: "center",
      width: edges[to] - edges[from],
    });
  });
}

function drawHeader(page: PDFPage, bold: PDFFont) {
  const edges = PPKBD_COLUMN_EDGES;
  const middle = HEADER_TOP + HEADER_HEIGHT / 2;
  const bottom = HEADER_TOP + HEADER_HEIGHT;

  for (const [from, to] of [[0, 1], [1, 2], [2, 3], [17, 18]]) {
    border(page, edges[from], edges[to], HEADER_TOP, bottom);
  }
  border(page, edges[3], edges[6], HEADER_TOP, middle);
  border(page, edges[6], edges[13], HEADER_TOP, middle);
  border(page, edges[13], edges[17], HEADER_TOP, middle);
  for (let index = 3; index < 17; index += 1) border(page, edges[index], edges[index + 1], middle, bottom);

  headerText(page, bold, "NO", 0, 1, HEADER_TOP, bottom);
  headerText(page, bold, "Lingkungan (LK/RT)", 1, 2, HEADER_TOP, bottom);
  headerText(page, bold, "JUMLAH PUS", 2, 3, HEADER_TOP, bottom);
  headerText(page, bold, "JUMLAH KELOMPOK UMUR PUS", 3, 6, HEADER_TOP, middle);
  headerText(page, bold, "JUMLAH PENGGUNA KB", 6, 13, HEADER_TOP, middle);
  headerText(page, bold, "ALASAN TIDAK BER-KB", 13, 17, HEADER_TOP, middle);
  headerText(page, bold, "KETERANGAN", 17, 18, HEADER_TOP, bottom);

  ["<20 TH", "20-30 TH", "> 30 TH", ...PPKBD_METHOD_LABELS, ...PPKBD_REASON_LABELS].forEach((label, index) => {
    headerText(page, bold, label, 3 + index, 4 + index, middle, bottom);
  });
  return bottom;
}

function drawRow(page: PDFPage, font: PDFFont, cells: (string | number)[], top: number) {
  const bottom = top + ROW_HEIGHT;
  cells.forEach((value, index) => {
    const left = PPKBD_COLUMN_EDGES[index];
    const right = PPKBD_COLUMN_EDGES[index + 1];
    border(page, left, right, top, bottom);
    if (value === "" || value === null || value === undefined) return;
    if (index === 1) {
      drawText(page, font, value, left + 3, top + (ROW_HEIGHT - FONT_SIZE) / 2);
    } else {
      drawText(page, font, value, left, top + (ROW_HEIGHT - FONT_SIZE) / 2, {
        align: "center",
        width: right - left,
      });
    }
  });
  return bottom;
}

async function loadLogo(doc: PDFDocument): Promise<PDFImage | null> {
  try {
    return await doc.embedPng(await readFile(path.join(process.cwd(), "public", "logo-bandar-lampung.png")));
  } catch {
    return null;
  }
}

async function embedSignature(doc: PDFDocument, signature: SignatureInfo) {
  if (!signature.image) return null;
  try {
    return signature.image.format === "png" ? await doc.embedPng(signature.image.bytes) : await doc.embedJpg(signature.image.bytes);
  } catch {
    return null;
  }
}

export async function createPpkbdPdfReport(report: ReportDocument): Promise<Uint8Array> {
  const format = report.ppkbdFormat;
  if (!format) throw new Error("Format laporan PPKBD tidak tersedia.");

  const doc = await PDFDocument.create();
  doc.setTitle(report.title);
  doc.setCreator("Sistem Informasi BKKBN Kelurahan Way Kandis");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await loadLogo(doc);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  if (logo) {
    const height = 57;
    page.drawImage(logo, { x: 67, y: topToY(40 + height), width: (logo.width / logo.height) * height, height });
  }
  drawText(page, bold, report.title, PAGE_WIDTH / 2, 58, { size: 20, align: "center" });

  const region = [
    ["Provinsi", report.region.province],
    ["Kab/Kota", report.region.city],
    ["Kecamatan", report.region.district],
    ["Kelurahan", report.region.village],
    ppkbdNameRow(report),
    ["Bulan", format.monthLabel],
  ];
  region.forEach(([label, value], index) => {
    const top = 108 + index * 11;
    drawText(page, font, label, 52, top, { size: 8 });
    drawText(page, font, value ? `: ${value}` : ":", format.leaderLabel ? 126 : 116, top, { size: 8 });
  });

  let y = drawHeader(page, bold);
  if (format.rows.length === 0) {
    y = drawRow(page, font, ["", "Tidak ada data", ...Array.from({ length: 16 }, () => "")], y);
  }
  for (const row of format.rows) {
    y = drawRow(page, font, ppkbdRowCells(row), y);
  }

  const signatureTop = Math.min(y + 14, PAGE_HEIGHT - 70);
  const slots = [
    { type: "kader_sub_ppkbd" as const, center: 220 },
    { type: "plkb" as const, center: 590 },
  ];
  for (const slot of slots) {
    const signature = report.signatures.find((item) => item.signerType === slot.type) ?? {
      signerType: slot.type,
      name: "",
      position: "",
    };
    drawText(page, font, ppkbdSignatureLabel(slot.type, format.leaderLabel), slot.center, signatureTop, { size: 8, align: "center" });
    const image = await embedSignature(doc, signature);
    if (image) {
      const width = slot.type === "plkb" ? 50 : 92;
      const height = slot.type === "plkb" ? 92 : 70;
      page.drawImage(image, {
        x: slot.center - width / 2,
        y: topToY(signatureTop + 8 + height),
        width,
        height,
      });
    }
    drawText(page, font, kbSignatureName(slot.type, signature.name), slot.center, signatureTop + 42, {
      size: 8,
      align: "center",
    });
    if (signature.nip) {
      drawText(page, font, `NIP. ${signature.nip}`, slot.center, signatureTop + 53, { size: 8, align: "center" });
    }
  }

  return doc.save();
}
