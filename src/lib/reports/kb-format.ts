import type { KbFormatRow, ReportDocument } from "./types";

// Batas kolom mengikuti tabel pada contoh laporan SUB PPKBD.
export const KB_COLUMN_EDGES = [
  50.2, 67.1, 152.4, 227.0, 249.0, 273.2, 297.3, 321.5, 345.6, 369.7, 393.9, 418.0, 442.2, 466.3, 490.5, 514.6,
  538.8, 562.9, 587.1, 611.2, 654.8, 698.3, 741.9,
];

export const KB_MONTH_LABELS = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGS", "SEP", "OK", "NO", "DES"];

export const KB_PAGE_WIDTH = 792;
export const KB_PAGE_HEIGHT = 612;

export function kbRowCells(row: KbFormatRow): string[] {
  return [
    String(row.number),
    row.husband,
    row.wife,
    row.pus ? "✓" : "",
    row.ageBelow20,
    row.age20to30,
    row.ageAbove30,
    ...row.months,
    row.reason,
    row.counseling,
    row.notes,
  ];
}

export function kbSignatureLabel(type: string, position: string) {
  if (type === "plkb") return "Mengetahui PLKB";
  if (position === "Kader KB dan Dalduk") return "Tanda Tangan Kader KB dan Dalduk";
  return position && position !== "Kader Sub PPKBD" ? position : "Tanda Tangan Kader Sub PPKBD";
}

export function kbSignatureName(type: string, name: string) {
  if (type === "plkb") return name || "....................................";
  if (!name) return "(....................................)";
  return `( ${name} )`;
}

export function isKbFormatReport(report: ReportDocument) {
  return report.type === "kesertaan-kb" && Boolean(report.kbFormat);
}

export function isPpkbdFormatReport(report: ReportDocument) {
  return report.type === "kesertaan-kb" && Boolean(report.ppkbdFormat);
}

export const PPKBD_METHOD_LABELS = ["IUD", "MOW", "MOP", "IMPLAN", "SUNTIK", "PIL", "KONDOM"];
export const PPKBD_REASON_LABELS = ["HAMIL", "IAS", "IAT", "TIA"];

export const PPKBD_COLUMN_EDGES = [
  50, 72, 176, 224, 258, 294, 330, 366, 402, 438, 476, 512, 546, 582, 614, 646, 678, 710, 742,
];

export function ppkbdRowCells(row: NonNullable<ReportDocument["ppkbdFormat"]>["rows"][number]): (string | number)[] {
  return [
    row.number,
    row.area,
    row.pus,
    row.ageBelow20,
    row.age20to30,
    row.ageAbove30,
    ...row.methods,
    ...row.reasons,
    row.notes,
  ];
}

export function ppkbdSignatureLabel(type: string, leader = "PPKBD") {
  return type === "plkb" ? "Mengetahui PLKB" : `Tanda Tangan ${leader}`;
}

export function ppkbdNameRow(report: ReportDocument): [string, string] {
  const format = report.ppkbdFormat;
  if (format?.leaderLabel) {
    const signer = report.signatures.find((item) => item.signerType === "kader_sub_ppkbd")?.name ?? "";
    return [`Nama ${format.leaderLabel}`, signer];
  }
  return ["Nama PPKBD", format?.ppkbdName || report.region.village];
}

export const KB_REGION_LABELS = [
  ["Provinsi", "province"],
  ["Kab/Kota", "city"],
  ["Kecamatan", "district"],
  ["Kelurahan", "village"],
  ["Lingkungan", "environment"],
  ["Nomor RT", "rt"],
] as const;
