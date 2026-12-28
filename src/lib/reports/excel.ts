import ExcelJS from "exceljs";
import type { ReportDocument, ReportTable } from "./types";
import { isKbFormatReport, isPpkbdFormatReport } from "./kb-format";
import { createKbExcelReport } from "./kb-excel";
import { createPpkbdExcelReport } from "./ppkbd-excel";

function safeCell(value: string | number) {
  if (typeof value === "number") return value;
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

function addTable(sheet: ExcelJS.Worksheet, table: ReportTable) {
  if (table.title) {
    const titleRow = sheet.addRow([table.title]);
    titleRow.font = { bold: true, size: 12 };
  }
  const header = sheet.addRow(table.columns.map((column) => column.label));
  header.eachCell((cell) => {
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9F2F3" } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  for (const row of table.rows) {
    const added = sheet.addRow(row.map(safeCell));
    added.eachCell((cell, columnNumber) => {
      const column = table.columns[columnNumber - 1];
      cell.alignment = {
        horizontal: column?.align ?? "left",
        vertical: "top",
        wrapText: true,
      };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
      if (typeof cell.value === "string" && /^\d{8,}$/.test(cell.value)) {
        cell.numFmt = "@";
      }
    });
  }
  sheet.addRow([]);
}

export async function createExcelReport(report: ReportDocument): Promise<Buffer> {
  if (isPpkbdFormatReport(report)) return createPpkbdExcelReport(report);
  if (isKbFormatReport(report)) return createKbExcelReport(report);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistem Informasi BKKBN Kelurahan Way Kandis";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Laporan", {
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const heading = [
    report.title,
    `Provinsi: ${report.region.province}`,
    `Kabupaten/Kota: ${report.region.city}`,
    `Kecamatan: ${report.region.district}`,
    `Kelurahan: ${report.region.village}`,
    ...(report.region.environment ? [`Lingkungan: ${report.region.environment}`] : []),
    ...(report.region.rt ? [`RT: ${report.region.rt}`] : []),
    ...(report.period ? [`Periode: ${report.period}`] : []),
    ...report.filters,
  ];
  heading.forEach((line, index) => {
    const row = sheet.addRow([safeCell(line)]);
    if (index === 0) row.font = { bold: true, size: 14 };
  });
  sheet.addRow([]);

  for (const table of report.tables) {
    table.columns.forEach((column, index) => {
      sheet.getColumn(index + 1).width = Math.max(8, Math.round(column.width / 6));
    });
    addTable(sheet, table);
  }

  if (report.tables[0]) {
    sheet.views = [{ state: "frozen", ySplit: heading.length + 2 }];
  }

  const summarySheet = workbook.addWorksheet("Rekapitulasi");
  summarySheet.addRow([`${report.title} - ${report.period}`]).font = { bold: true, size: 14 };
  summarySheet.addRow([]);
  for (const table of report.summary) {
    table.columns.forEach((column, index) => {
      const current = summarySheet.getColumn(index + 1).width ?? 8;
      summarySheet.getColumn(index + 1).width = Math.max(current, Math.round(column.width / 6), 10);
    });
    addTable(summarySheet, table);
  }

  const signatureSheet = workbook.addWorksheet("Tanda Tangan");
  signatureSheet.getColumn(1).width = 40;
  signatureSheet.getColumn(3).width = 40;
  report.signatures.forEach((signature, index) => {
    const column = index === 0 ? 1 : 3;
    signatureSheet.getCell(1, column).value = safeCell(signature.position);
    signatureSheet.getCell(6, column).value = safeCell(signature.name ? `(${signature.name})` : "(........................)");
    if (signature.image) {
      const imageId = workbook.addImage({
        buffer: Buffer.from(signature.image.bytes) as unknown as ExcelJS.Buffer,
        extension: signature.image.format === "png" ? "png" : "jpeg",
      });
      signatureSheet.addImage(imageId, {
        tl: { col: column - 1, row: 1 },
        ext: { width: 140, height: 70 },
      });
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
