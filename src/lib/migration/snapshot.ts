import ExcelJS from "exceljs";
import type { LegacyData, MigrationPlan } from "./plan";
import { SOURCE_LABELS, clean, type LegacySource } from "./legacy";
import type { ImportResult } from "./import";

export type Snapshot = {
  version: 1;
  createdAt: string;
  reportYear: number;
  sources: LegacyData;
  sourceErrors: Partial<Record<LegacySource, string>>;
  uploadedFileName?: string;
};

export const SNAPSHOT_PATTERN = /^snapshots\/\d{4}-\d{2}-\d{2}T[\d-]+Z\.json$/;
export const RECONCILIATION_PATTERN = /^reconciliation\/[A-Za-z0-9._-]+\.xlsx$/;

function safeCell(value: string | number) {
  if (typeof value === "number") return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function styleHeader(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9F2F3" } };
  });
}

export async function createReconciliationWorkbook(
  snapshot: Snapshot,
  plan: MigrationPlan,
  results: ImportResult[] | null,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistem Informasi BKKBN Kelurahan Way Kandis";

  const summary = workbook.addWorksheet("Ringkasan");
  summary.addRow(["Rekonsiliasi migrasi data lama"]).font = { bold: true, size: 14 };
  summary.addRow(["Waktu salinan sumber", snapshot.createdAt]);
  summary.addRow(["Tahun laporan kesertaan KB", snapshot.reportYear]);
  if (snapshot.uploadedFileName) summary.addRow(["Berkas unggahan pendataan", safeCell(snapshot.uploadedFileName)]);
  summary.addRow([]);
  styleHeader(summary.addRow(["Sumber", "Jumlah baris", "Baris kosong", "Baris berisi", "Baris tercakup rencana", "Baris ditahan"]));
  for (const count of plan.sourceCounts) {
    summary.addRow([count.source, count.rows, count.blank, count.candidates, count.planned, count.held]);
  }
  summary.addRow([]);
  for (const [source, error] of Object.entries(snapshot.sourceErrors)) {
    summary.addRow([`Kendala sumber ${SOURCE_LABELS[source as LegacySource] ?? source}`, safeCell(error ?? "")]);
  }
  summary.getColumn(1).width = 48;
  for (let column = 2; column <= 6; column += 1) summary.getColumn(column).width = 22;

  if (results) {
    const imported = workbook.addWorksheet("Hasil Impor");
    styleHeader(imported.addRow(["Tabel", "Direncanakan", "Ditambahkan", "Sudah ada", "Gagal", "Jumlah di database setelah impor", "Keterangan"]));
    for (const result of results) {
      imported.addRow([
        result.table,
        result.planned,
        result.inserted,
        result.existing,
        result.failed,
        result.totalAfter ?? "",
        safeCell(result.error ?? ""),
      ]);
    }
    imported.getColumn(1).width = 28;
    imported.getColumn(7).width = 60;
  }

  const issues = workbook.addWorksheet("Temuan");
  styleHeader(issues.addRow(["Sumber", "Baris sumber", "Kolom", "Nilai", "Temuan", "Tindakan"]));
  for (const issue of plan.issues) {
    issues.addRow([issue.source, issue.row || "", issue.field, safeCell(issue.value), safeCell(issue.issue), issue.action]);
  }
  [40, 12, 32, 50, 80, 28].forEach((width, index) => {
    issues.getColumn(index + 1).width = width;
  });

  for (const source of Object.keys(snapshot.sources) as LegacySource[]) {
    const rows = snapshot.sources[source] ?? [];
    const sheetName = `Sumber ${SOURCE_LABELS[source]}`
      .replace(/[*?:\\/[\]]/g, "-")
      .replace(/^'+|'+$/g, "")
      .slice(0, 31)
      .trim();
    const sheet = workbook.addWorksheet(sheetName || `Sumber ${source}`);
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    styleHeader(sheet.addRow(["Baris sumber", ...headers.map((header) => header.trim())]));
    rows.forEach((row, index) => {
      sheet.addRow([index + 2, ...headers.map((header) => safeCell(clean(row[header])))]);
    });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
