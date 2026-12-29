import { periodTerms, type PeriodStructure } from "@/lib/periods/shared";

export const REPORT_TYPES = [
  { value: "kesertaan-kb", label: "Kesertaan KB" },
  { value: "tpk", label: "TPK" },
  { value: "akseptor", label: "Akseptor KB" },
  { value: "data-kerja", label: "Data Kerja SUB PPKBD" },
] as const;

export type ReportType = (typeof REPORT_TYPES)[number]["value"];

export type ReportFilters = {
  type: ReportType;
  year: number;
  month: number | null;
  monthFrom: number | null;
  monthTo: number | null;
  cadreId: string | null;
  teamId: string | null;
  rt: string | null;
  pkkbdSigner?: string;
  plkbSigner?: string;
};

export type ReportFilterField = "year" | "month" | "rt" | "cadre" | "team";

export const REPORT_FILTER_FIELDS: Record<ReportType, ReportFilterField[]> = {
  "kesertaan-kb": ["year", "month", "cadre"],
  tpk: ["year", "month", "cadre", "team"],
  akseptor: ["year", "month", "cadre"],
  "data-kerja": ["year", "month", "cadre"],
};

export function reportUsesFilter(type: ReportType, field: ReportFilterField, structure?: unknown) {
  if (type === "tpk" && field === "cadre" && periodTerms(structure).isNew) return false;
  return REPORT_FILTER_FIELDS[type].includes(field);
}

export type ReportColumn = {
  key: string;
  label: string;
  width: number;
  align?: "left" | "center" | "right";
};

export type ReportTable = {
  title?: string;
  columns: ReportColumn[];
  rows: (string | number)[][];
};

export type KbFormatRow = {
  number: number;
  husband: string;
  wife: string;
  pus: boolean;
  ageBelow20: string;
  age20to30: string;
  ageAbove30: string;
  months: string[];
  reason: string;
  counseling: string;
  notes: string;
};

export type KbFormatSummaryRow = {
  label: string;
  counts: (number | "")[];
  legend: string;
};

export type KbFormat = {
  year: number;
  rows: KbFormatRow[];
  summary: KbFormatSummaryRow[];
};

export type PpkbdFormatRow = {
  number: number;
  area: string;
  pus: number;
  ageBelow20: number;
  age20to30: number;
  ageAbove30: number;
  methods: number[];
  reasons: number[];
  notes: string;
};

export type PpkbdFormat = {
  month: number | null;
  monthLabel: string;
  ppkbdName: string;
  leaderLabel?: string;
  rows: PpkbdFormatRow[];
};

export type ReportDocument = {
  type: ReportType;
  structure?: PeriodStructure;
  kbFormat?: KbFormat;
  ppkbdFormat?: PpkbdFormat;
  title: string;
  period: string;
  region: {
    province: string;
    city: string;
    district: string;
    village: string;
    environment: string;
    rt: string;
  };
  filters: string[];
  tables: ReportTable[];
  summary: ReportTable[];
  landscape: boolean;
  signatures: SignatureInfo[];
};

export type SignatureInfo = {
  signerType: "kader_sub_ppkbd" | "plkb";
  name: string;
  position: string;
  nip?: string;
  image?: { bytes: Uint8Array; format: "png" | "jpg" };
};

export function reportTypeLabel(type: string, structure?: unknown) {
  const terms = periodTerms(structure);
  if (terms.isNew && type === "tpk") return terms.assistance;
  if (terms.isNew && type === "data-kerja") return `Data Kerja ${terms.cadreGroup}`;
  return REPORT_TYPES.find((item) => item.value === type)?.label ?? type;
}

export function isReportType(value: unknown): value is ReportType {
  return REPORT_TYPES.some((item) => item.value === value);
}

export const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
