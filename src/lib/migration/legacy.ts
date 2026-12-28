import ExcelJS from "exceljs";

// URL sumber disimpan di environment variable server.
export const LEGACY_SOURCES = {
  tpk: "LEGACY_SOURCE_TPK",
  akseptor: "LEGACY_SOURCE_AKSEPTOR",
  kerja: "LEGACY_SOURCE_KERJA",
  kb: "LEGACY_SOURCE_KB",
  pendataan: "LEGACY_SOURCE_PENDATAAN",
} as const;

export type LegacySource = keyof typeof LEGACY_SOURCES;
export type LegacyRow = Record<string, unknown>;

export const SOURCE_LABELS: Record<LegacySource, string> = {
  tpk: "TPK",
  akseptor: "Akseptor KB",
  kerja: "Data Kerja SUB PPKBD",
  kb: "Kesertaan KB per bulan",
  pendataan: "Pendataan Baduta/Balita dan Ibu Hamil",
};

export type LegacyIssue = {
  source: string;
  row: number;
  field: string;
  value: string;
  issue: string;
  action: "diimpor dengan penyesuaian" | "ditahan untuk pemeriksaan" | "dilewati";
};

export async function fetchLegacy(source: LegacySource): Promise<{ rows: LegacyRow[]; error?: string }> {
  const url = process.env[LEGACY_SOURCES[source]]?.trim();
  if (!url) {
    return { rows: [], error: `Sumber ${SOURCE_LABELS[source]} belum dikonfigurasi (${LEGACY_SOURCES[source]}).` };
  }
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      return { rows: [], error: `Sumber ${SOURCE_LABELS[source]} merespons HTTP ${response.status}.` };
    }
    const json = (await response.json()) as { success?: boolean; data?: unknown } | unknown[];
    const data = Array.isArray(json) ? json : json.data;
    if (!Array.isArray(data)) {
      return { rows: [], error: `Sumber ${SOURCE_LABELS[source]} tidak mengembalikan daftar data.` };
    }
    return {
      rows: data.filter((row): row is LegacyRow => Boolean(row) && typeof row === "object"),
    };
  } catch {
    return { rows: [], error: `Sumber ${SOURCE_LABELS[source]} tidak dapat diakses.` };
  }
}

export function clean(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && typeof value === "object") {
    const object = value as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(object.richText)) return object.richText.map((part) => part.text).join("").replace(/\s+/g, " ").trim();
    if (object.text !== undefined) return clean(object.text);
    if (object.result !== undefined) return clean(object.result);
  }
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function keyOf(value: unknown) {
  return clean(value).toLocaleLowerCase("id-ID");
}

const monthNames: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

export function parseMonthName(value: unknown) {
  return monthNames[keyOf(value)] ?? null;
}

function validDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (year < 1900 || year > 2200) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseLegacyDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return validDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  const text = clean(value);
  if (!text) return null;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{1,2})\s*[-/.;]\s*(\d{1,2})\s*[-/.;]+\s*(\d{4})$/);
  if (match) return validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  match = text.match(/^(\d{1,2})-(\d{2})(\d{4})$/);
  if (match) return validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  match = text.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i);
  if (match) {
    const month = monthNames[match[2].toLowerCase()];
    return month ? validDate(Number(match[3]), month, Number(match[1])) : null;
  }
  if (/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{4}/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      return validDate(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
    }
  }
  return null;
}

export function timestampYear(value: unknown) {
  const text = clean(value);
  const match = text.match(/^(\d{4})-\d{2}-\d{2}/);
  return match ? Number(match[1]) : null;
}

export function parseCount(value: unknown): { value: number; issue?: string } {
  const text = clean(value);
  if (!text) return { value: 0 };
  if (/^\d+$/.test(text)) return { value: Number(text) };
  if (text === "-" || text === ".") return { value: 0, issue: `Nilai "${text}" disimpan sebagai 0.` };
  return { value: 0, issue: `Nilai "${text}" bukan bilangan bulat dan disimpan sebagai 0.` };
}

export function parseOptionalInteger(value: unknown, max: number): { value: number | null; issue?: string } {
  const text = clean(value);
  if (!text) return { value: null };
  if (/^\d+$/.test(text)) {
    const number = Number(text);
    if (number <= max) return { value: number };
    return { value: null, issue: `Nilai ${number} melebihi batas ${max} dan dikosongkan.` };
  }
  const words: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7 };
  const word = words[keyOf(text)];
  if (word !== undefined) return { value: word, issue: `Nilai teks "${text}" diubah menjadi ${word}.` };
  return { value: null, issue: `Nilai "${text}" tidak dapat diubah menjadi angka dan dikosongkan.` };
}

export function parseDecimal(value: unknown): number | null {
  const text = clean(value).replace(",", ".").replace(/[^\d.]/g, "");
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) && number > 0 ? number : null;
}

const methodMap: Record<string, string> = {
  iud: "I",
  "iud (spiral)": "I",
  i: "I",
  mow: "OW",
  "mow (steril perempuan)": "OW",
  ow: "OW",
  mop: "OP",
  op: "OP",
  implan: "IP",
  "implan (susuk)": "IP",
  ip: "IP",
  imp: "IP",
  suntik: "S",
  stk: "S",
  s: "S",
  pil: "P",
  "pil kb": "P",
  p: "P",
  kondom: "K",
  kdm: "K",
  k: "K",
};

export function mapKbMethod(value: unknown): { value: string | null; issue?: string } {
  const text = clean(value);
  if (!text || text === "-") return { value: null };
  const mapped = methodMap[keyOf(text)];
  if (mapped) return { value: mapped };
  return { value: null, issue: `Kode KB "${text}" tidak dikenal dan dikosongkan.` };
}

export function mapReason(value: unknown): { value: string | null; issue?: string } {
  const text = clean(value).toUpperCase();
  if (!text || text === "-") return { value: null };
  if (["HAMIL", "IAS", "IAT", "TIA"].includes(text)) return { value: text };
  if (text === "TIAL") return { value: "TIA", issue: 'Alasan "TIAL" diubah menjadi "TIA".' };
  return { value: null, issue: `Alasan tidak KB "${text}" tidak dikenal dan dikosongkan.` };
}

export function ageGroup(row: LegacyRow) {
  const groups: string[] = [];
  if (clean(field(row, "<20 TH"))) groups.push("<20 TH");
  if (clean(field(row, "20-30 TH"))) groups.push("20-30 TH");
  if (clean(field(row, "> 30 TH"))) groups.push("> 30 TH");
  return { value: groups.length === 1 ? groups[0] : groups.join(", ") || null, count: groups.length };
}

export function familyKey(row: LegacyRow) {
  return [keyOf(field(row, "Nama KK")), keyOf(field(row, "Nama Istri")), parseLegacyDate(field(row, "Tanggal Lahir Istri")) ?? keyOf(field(row, "Tanggal Lahir Istri"))].join("|");
}

export const LEGACY_MONTH_COLUMNS = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGS", "SEP", "OKT", "NOV", "DES"];
export const DB_MONTH_COLUMNS = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "ags", "sep", "okt", "nov", "des"];

export function field(row: LegacyRow, name: string) {
  if (name in row) return row[name];
  const target = name.trim().toLocaleLowerCase("id-ID");
  const match = Object.keys(row).find((key) => key.trim().toLocaleLowerCase("id-ID") === target);
  return match ? row[match] : undefined;
}

export function isBlankRow(row: LegacyRow) {
  return Object.entries(row).every(([key, value]) => key.trim().toLowerCase() === "timestamp" || !clean(value));
}

export function contentSignature(row: LegacyRow, ignore: string[] = ["Timestamp"]) {
  return JSON.stringify(
    Object.keys(row)
      .filter((key) => !ignore.includes(key.trim()))
      .sort()
      .map((key) => [key.trim().toLowerCase(), keyOf(row[key])]),
  );
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function parseUploadedFile(file: File): Promise<{ rows: LegacyRow[]; error?: string }> {
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith(".json")) {
      const json = JSON.parse(await file.text()) as { data?: unknown } | unknown[];
      const data = Array.isArray(json) ? json : json.data;
      if (!Array.isArray(data)) return { rows: [], error: "Berkas JSON tidak berisi daftar data." };
      return { rows: data.filter((row): row is LegacyRow => Boolean(row) && typeof row === "object") };
    }

    if (name.endsWith(".csv")) {
      const table = parseCsv(await file.text());
      const [headers = [], ...body] = table;
      return {
        rows: body
          .filter((cells) => cells.some((cell) => cell.trim()))
          .map((cells) => Object.fromEntries(headers.map((header, index) => [header.trim() || `Kolom${index + 1}`, cells[index] ?? ""]))),
      };
    }

    if (name.endsWith(".xlsx")) {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets.find((item) => item.rowCount > 1) ?? workbook.worksheets[0];
      if (!sheet) return { rows: [], error: "Berkas XLSX tidak memiliki sheet." };
      let headerRowNumber = 1;
      for (let number = 1; number <= Math.min(5, sheet.rowCount); number += 1) {
        if (sheet.getRow(number).actualCellCount > 1) {
          headerRowNumber = number;
          break;
        }
      }
      const headers: string[] = [];
      sheet.getRow(headerRowNumber).eachCell({ includeEmpty: true }, (cell, column) => {
        headers[column] = clean(cell.value) || `Kolom${column}`;
      });
      const rows: LegacyRow[] = [];
      for (let number = headerRowNumber + 1; number <= sheet.rowCount; number += 1) {
        const sourceRow = sheet.getRow(number);
        const row: LegacyRow = {};
        headers.forEach((header, column) => {
          if (!header) return;
          const value = sourceRow.getCell(column).value;
          row[header] = value instanceof Date ? value.toISOString().slice(0, 10) : clean(value);
        });
        if (Object.values(row).some((value) => clean(value))) rows.push(row);
      }
      return { rows };
    }

    return { rows: [], error: "Format berkas harus JSON, CSV, atau XLSX." };
  } catch {
    return { rows: [], error: "Berkas tidak dapat dibaca." };
  }
}
