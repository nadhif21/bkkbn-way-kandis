import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import type { ReportDocument, SignatureInfo } from "./types";
import {
  KB_COLUMN_EDGES,
  KB_MONTH_LABELS,
  KB_REGION_LABELS,
  kbRowCells,
  kbSignatureLabel,
  kbSignatureName,
} from "./kb-format";

const thin: Partial<ExcelJS.Borders> = {
  top: { style: "thin" },
  left: { style: "thin" },
  bottom: { style: "thin" },
  right: { style: "thin" },
};

function safeCell(value: string | number) {
  if (typeof value === "number") return value;
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

function borderRange(sheet: ExcelJS.Worksheet, rowStart: number, colStart: number, rowEnd: number, colEnd: number) {
  for (let row = rowStart; row <= rowEnd; row += 1) {
    for (let col = colStart; col <= colEnd; col += 1) {
      sheet.getCell(row, col).border = thin;
    }
  }
}

function styleCells(
  sheet: ExcelJS.Worksheet,
  rowStart: number,
  colStart: number,
  rowEnd: number,
  colEnd: number,
  options: { bold?: boolean; align?: "left" | "center"; size?: number } = {},
) {
  for (let row = rowStart; row <= rowEnd; row += 1) {
    for (let col = colStart; col <= colEnd; col += 1) {
      const cell = sheet.getCell(row, col);
      cell.font = { name: "Arial", size: options.size ?? 7, bold: options.bold ?? false };
      cell.alignment = { horizontal: options.align ?? "center", vertical: "middle", wrapText: true };
    }
  }
}

export async function createKbExcelReport(report: ReportDocument): Promise<Buffer> {
  const format = report.kbFormat;
  if (!format) throw new Error("Format laporan kesertaan KB tidak tersedia.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistem Informasi BKKBN Kelurahan Way Kandis";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(report.structure === "pendamping" ? "Laporan KB dan Dalduk" : "Laporan SUB PPKBD", {
    pageSetup: {
      orientation: "landscape",
      paperSize: 1 as ExcelJS.PaperSize,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 },
    },
    views: [{ showGridLines: false }],
  });

  const tableWidth = KB_COLUMN_EDGES[KB_COLUMN_EDGES.length - 1] - KB_COLUMN_EDGES[0];
  KB_COLUMN_EDGES.slice(1).forEach((edge, index) => {
    const points = edge - KB_COLUMN_EDGES[index];
    sheet.getColumn(index + 1).width = Math.max(3, (points / tableWidth) * 150);
  });

  sheet.getRow(1).height = 18;
  sheet.getRow(2).height = 18;
  sheet.mergeCells(1, 1, 3, 22);
  const title = sheet.getCell(1, 1);
  title.value = report.title;
  title.font = { name: "Arial", size: 20, bold: true };
  title.alignment = { horizontal: "center", vertical: "middle" };

  try {
    const logo = await readFile(path.join(process.cwd(), "public", "logo-bandar-lampung.png"));
    const imageId = workbook.addImage({ buffer: logo as unknown as ExcelJS.Buffer, extension: "png" });
    sheet.addImage(imageId, { tl: { col: 1.1, row: 0.3 }, ext: { width: 50, height: 57 } });
  } catch {
    // Logo tidak tersedia; laporan tetap dibuat.
  }

  KB_REGION_LABELS.forEach(([label, key], index) => {
    const row = 5 + index;
    sheet.getRow(row).height = 11;
    sheet.mergeCells(row, 1, row, 2);
    sheet.mergeCells(row, 3, row, 8);
    const labelCell = sheet.getCell(row, 1);
    labelCell.value = label;
    labelCell.font = { name: "Arial", size: 7 };
    labelCell.alignment = { horizontal: "left", vertical: "middle" };
    const value = report.region[key];
    const valueCell = sheet.getCell(row, 3);
    valueCell.value = safeCell(value ? `: ${value}` : key === "environment" ? "" : ":");
    valueCell.font = { name: "Arial", size: 7 };
    valueCell.alignment = { horizontal: "left", vertical: "middle" };
  });

  const headerTop = 12;
  const headerBottom = 13;
  sheet.getRow(headerTop).height = 13;
  sheet.getRow(headerBottom).height = 13;

  const mergeHeader = (row1: number, col1: number, row2: number, col2: number, value: string) => {
    if (row1 !== row2 || col1 !== col2) sheet.mergeCells(row1, col1, row2, col2);
    sheet.getCell(row1, col1).value = value;
  };

  mergeHeader(headerTop, 1, headerBottom, 1, "NO");
  mergeHeader(headerTop, 2, headerTop, 3, "NAMA");
  mergeHeader(headerBottom, 2, headerBottom, 2, "SUAMI");
  mergeHeader(headerBottom, 3, headerBottom, 3, "ISTRI");
  mergeHeader(headerTop, 4, headerBottom, 4, "PUS");
  mergeHeader(headerTop, 5, headerTop, 7, "KELOMPOK UMUR PUS");
  mergeHeader(headerBottom, 5, headerBottom, 5, "<20 TH");
  mergeHeader(headerBottom, 6, headerBottom, 6, "20-30 TH");
  mergeHeader(headerBottom, 7, headerBottom, 7, "> 30 TH");
  mergeHeader(headerTop, 8, headerTop, 19, "KESERTAAN KB/BULAN");
  KB_MONTH_LABELS.forEach((label, index) => mergeHeader(headerBottom, 8 + index, headerBottom, 8 + index, label));
  mergeHeader(headerTop, 20, headerBottom, 20, "ALASAN TIDAK KB");
  mergeHeader(headerTop, 21, headerBottom, 21, "PENYULUHAN");
  mergeHeader(headerTop, 22, headerBottom, 22, "KETERANGAN");
  borderRange(sheet, headerTop, 1, headerBottom, 22);
  styleCells(sheet, headerTop, 1, headerBottom, 22, { bold: true });

  let rowNumber = headerBottom + 1;
  const rows = format.rows.length
    ? format.rows.map(kbRowCells)
    : [["", "Tidak ada data", ...Array.from({ length: 20 }, () => "")]];

  for (const cells of rows) {
    sheet.getRow(rowNumber).height = 12;
    cells.forEach((value, index) => {
      const cell = sheet.getCell(rowNumber, index + 1);
      const numeric = index === 0 || (index >= 4 && index <= 6);
      cell.value = numeric && /^\d+$/.test(value) ? Number(value) : safeCell(value);
      cell.border = thin;
      cell.font = { name: "Arial", size: 7 };
      cell.alignment = {
        horizontal: index === 1 || index === 2 ? "left" : "center",
        vertical: "middle",
        wrapText: false,
      };
    });
    rowNumber += 1;
  }

  const summaryStart = rowNumber;
  format.summary.forEach((item, index) => {
    const row = summaryStart + index;
    sheet.getRow(row).height = 12;
    sheet.mergeCells(row, 5, row, 7);
    sheet.getCell(row, 5).value = item.label;
    item.counts.forEach((count, monthIndex) => {
      sheet.getCell(row, 8 + monthIndex).value = count === "" ? null : count;
    });
    sheet.mergeCells(row, 20, row, 22);
    sheet.getCell(row, 20).value = item.legend;
    borderRange(sheet, row, 5, row, 22);
    styleCells(sheet, row, 8, row, 19);
    styleCells(sheet, row, 5, row, 7, { align: "left" });
    styleCells(sheet, row, 20, row, 22, { align: "left" });
  });
  const summaryEnd = summaryStart + format.summary.length - 1;
  sheet.mergeCells(summaryStart, 1, summaryEnd, 4);
  sheet.getCell(summaryStart, 1).value = "Jumlah";
  borderRange(sheet, summaryStart, 1, summaryEnd, 4);
  styleCells(sheet, summaryStart, 1, summaryEnd, 4);

  const signatureRow = summaryEnd + 2;
  const signatureSlots: { type: SignatureInfo["signerType"]; from: number; to: number }[] = [
    { type: "kader_sub_ppkbd", from: 1, to: 10 },
    { type: "plkb", from: 13, to: 22 },
  ];
  for (const slot of signatureSlots) {
    const signature = report.signatures.find((item) => item.signerType === slot.type);
    const labelRow = signatureRow;
    const nameRow = signatureRow + 5;
    sheet.mergeCells(labelRow, slot.from, labelRow, slot.to);
    sheet.getCell(labelRow, slot.from).value = kbSignatureLabel(slot.type, signature?.position ?? "");
    sheet.getCell(labelRow, slot.from).font = { name: "Arial", size: 7 };
    sheet.getCell(labelRow, slot.from).alignment = { horizontal: "center" };

    sheet.mergeCells(nameRow, slot.from, nameRow, slot.to);
    sheet.getCell(nameRow, slot.from).value = kbSignatureName(slot.type, signature?.name ?? "");
    sheet.getCell(nameRow, slot.from).font = { name: "Arial", size: 7 };
    sheet.getCell(nameRow, slot.from).alignment = { horizontal: "center" };

    if (signature?.image) {
      const imageId = workbook.addImage({
        buffer: Buffer.from(signature.image.bytes) as unknown as ExcelJS.Buffer,
        extension: signature.image.format === "png" ? "png" : "jpeg",
      });
      const center = (slot.from + slot.to) / 2;
      sheet.addImage(imageId, {
        tl: { col: center - 1.5, row: labelRow },
        ext: slot.type === "plkb" ? { width: 67, height: 123 } : { width: 123, height: 164 },
      });
    }

    if (signature?.nip) {
      const nipRow = nameRow + 1;
      sheet.mergeCells(nipRow, slot.from, nipRow, slot.to);
      sheet.getCell(nipRow, slot.from).value = `NIP. ${signature.nip}`;
      sheet.getCell(nipRow, slot.from).font = { name: "Arial", size: 7 };
      sheet.getCell(nipRow, slot.from).alignment = { horizontal: "center" };
    }
  }

  sheet.pageSetup.printArea = `A1:V${signatureRow + 6}`;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
