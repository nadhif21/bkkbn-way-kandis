import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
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

export async function createPpkbdExcelReport(report: ReportDocument): Promise<Buffer> {
  const format = report.ppkbdFormat;
  if (!format) throw new Error("Format laporan PPKBD tidak tersedia.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistem Informasi BKKBN Kelurahan Way Kandis";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(`Laporan ${format.leaderLabel ?? "PPKBD"}`, {
    pageSetup: {
      orientation: "landscape",
      paperSize: 1 as ExcelJS.PaperSize,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 },
    },
    views: [{ showGridLines: false }],
  });

  const tableWidth = PPKBD_COLUMN_EDGES[PPKBD_COLUMN_EDGES.length - 1] - PPKBD_COLUMN_EDGES[0];
  PPKBD_COLUMN_EDGES.slice(1).forEach((edge, index) => {
    sheet.getColumn(index + 1).width = Math.max(4, ((edge - PPKBD_COLUMN_EDGES[index]) / tableWidth) * 130);
  });

  sheet.mergeCells(1, 1, 3, 18);
  const title = sheet.getCell(1, 1);
  title.value = report.title;
  title.font = { name: "Arial", size: 20, bold: true };
  title.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(1).height = 18;
  sheet.getRow(2).height = 18;
  sheet.getRow(3).height = 18;

  try {
    const logo = await readFile(path.join(process.cwd(), "public", "logo-bandar-lampung.png"));
    const imageId = workbook.addImage({ buffer: logo as unknown as ExcelJS.Buffer, extension: "png" });
    sheet.addImage(imageId, { tl: { col: 1.1, row: 0.3 }, ext: { width: 50, height: 57 } });
  } catch {
    // Logo tidak tersedia; laporan tetap dibuat.
  }

  const region = [
    ["Provinsi", report.region.province],
    ["Kab/Kota", report.region.city],
    ["Kecamatan", report.region.district],
    ["Kelurahan", report.region.village],
    ppkbdNameRow(report),
    ["Bulan", format.monthLabel],
  ];
  region.forEach(([label, value], index) => {
    const row = 5 + index;
    sheet.getRow(row).height = 14;
    sheet.getCell(row, 2).value = label;
    sheet.mergeCells(row, 3, row, 6);
    sheet.getCell(row, 3).value = safeCell(value ? `: ${value}` : ":");
    for (const column of [2, 3]) {
      const cell = sheet.getCell(row, column);
      cell.font = { name: "Arial", size: 9 };
      cell.alignment = { horizontal: "left", vertical: "middle" };
    }
  });

  const headerTop = 12;
  const headerBottom = 13;
  const mergeHeader = (row1: number, col1: number, row2: number, col2: number, value: string) => {
    if (row1 !== row2 || col1 !== col2) sheet.mergeCells(row1, col1, row2, col2);
    sheet.getCell(row1, col1).value = value;
  };
  mergeHeader(headerTop, 1, headerBottom, 1, "NO");
  mergeHeader(headerTop, 2, headerBottom, 2, "Lingkungan (LK/RT)");
  mergeHeader(headerTop, 3, headerBottom, 3, "JUMLAH PUS");
  mergeHeader(headerTop, 4, headerTop, 6, "JUMLAH KELOMPOK UMUR PUS");
  mergeHeader(headerTop, 7, headerTop, 13, "JUMLAH PENGGUNA KB");
  mergeHeader(headerTop, 14, headerTop, 17, "ALASAN TIDAK BER-KB");
  mergeHeader(headerTop, 18, headerBottom, 18, "KETERANGAN");
  ["<20 TH", "20-30 TH", "> 30 TH", ...PPKBD_METHOD_LABELS, ...PPKBD_REASON_LABELS].forEach((label, index) => {
    mergeHeader(headerBottom, 4 + index, headerBottom, 4 + index, label);
  });

  for (let row = headerTop; row <= headerBottom; row += 1) {
    sheet.getRow(row).height = 20;
    for (let column = 1; column <= 18; column += 1) {
      const cell = sheet.getCell(row, column);
      cell.border = thin;
      cell.font = { name: "Arial", size: 8, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }
  }

  let rowNumber = headerBottom + 1;
  const rows = format.rows.length
    ? format.rows.map(ppkbdRowCells)
    : [["", "Tidak ada data", ...Array.from({ length: 16 }, () => "")]];
  for (const cells of rows) {
    sheet.getRow(rowNumber).height = 18;
    cells.forEach((value, index) => {
      const cell = sheet.getCell(rowNumber, index + 1);
      cell.value = safeCell(value);
      cell.border = thin;
      cell.font = { name: "Arial", size: 9 };
      cell.alignment = { horizontal: index === 1 ? "left" : "center", vertical: "middle" };
    });
    rowNumber += 1;
  }

  const labelRow = rowNumber + 2;
  const nameRow = labelRow + 5;
  const slots: { type: SignatureInfo["signerType"]; from: number; to: number }[] = [
    { type: "kader_sub_ppkbd", from: 1, to: 8 },
    { type: "plkb", from: 11, to: 18 },
  ];
  for (const slot of slots) {
    const signature = report.signatures.find((item) => item.signerType === slot.type);
    sheet.mergeCells(labelRow, slot.from, labelRow, slot.to);
    sheet.getCell(labelRow, slot.from).value = ppkbdSignatureLabel(slot.type, format.leaderLabel);
    sheet.getCell(labelRow, slot.from).font = { name: "Arial", size: 9 };
    sheet.getCell(labelRow, slot.from).alignment = { horizontal: "center" };

    sheet.mergeCells(nameRow, slot.from, nameRow, slot.to);
    sheet.getCell(nameRow, slot.from).value = safeCell(kbSignatureName(slot.type, signature?.name ?? ""));
    sheet.getCell(nameRow, slot.from).font = { name: "Arial", size: 9 };
    sheet.getCell(nameRow, slot.from).alignment = { horizontal: "center" };

    if (signature?.image) {
      const imageId = workbook.addImage({
        buffer: Buffer.from(signature.image.bytes) as unknown as ExcelJS.Buffer,
        extension: signature.image.format === "png" ? "png" : "jpeg",
      });
      const center = (slot.from + slot.to) / 2;
      sheet.addImage(imageId, {
        tl: { col: center - 1.5, row: labelRow },
        ext: slot.type === "plkb" ? { width: 67, height: 123 } : { width: 100, height: 70 },
      });
    }
    if (signature?.nip) {
      sheet.mergeCells(nameRow + 1, slot.from, nameRow + 1, slot.to);
      sheet.getCell(nameRow + 1, slot.from).value = `NIP. ${signature.nip}`;
      sheet.getCell(nameRow + 1, slot.from).font = { name: "Arial", size: 9 };
      sheet.getCell(nameRow + 1, slot.from).alignment = { horizontal: "center" };
    }
  }

  sheet.pageSetup.printArea = `A1:R${nameRow + 2}`;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
