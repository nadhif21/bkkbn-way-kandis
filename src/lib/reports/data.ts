import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KB_CODE_NAMES, KB_CODES, MONTHS, UUID_PATTERN } from "@/lib/modules/definitions";
import { fetchAllRows } from "@/lib/modules/references";
import kbSourceOrder from "./kb-source-order.json";
import { cadreInfo, familyPlacement, loadFamilyAreas, loadPeriodContext, loadPeriods, resolvePeriod, type PeriodContext } from "@/lib/periods/data";
import { periodTerms, summarizeAreas, teamLabel } from "@/lib/periods/shared";
import {
  MONTH_NAMES,
  isReportType,
  reportUsesFilter,
  type ReportDocument,
  type ReportFilters,
  type ReportTable,
  type SignatureInfo,
} from "./types";

type Row = Record<string, unknown>;

export function parseReportFilters(params: URLSearchParams | Record<string, string | string[] | undefined>): ReportFilters | { error: string } {
  const get = (key: string) => {
    if (params instanceof URLSearchParams) return params.get(key) ?? "";
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };

  const type = get("jenis") || "kesertaan-kb";
  if (!isReportType(type)) return { error: "Jenis laporan tidak dikenal." };

  const currentYear = new Date().getFullYear();
  const yearText = get("tahun") || String(currentYear);
  if (!/^\d{4}$/.test(yearText) || Number(yearText) < 1900 || Number(yearText) > 2200) {
    return { error: "Tahun laporan tidak valid." };
  }

  const parseMonth = (value: string) => {
    if (!/^\d{1,2}$/.test(value) || Number(value) < 1 || Number(value) > 12) return null;
    return Number(value);
  };

  const monthText = get("bulan");
  let month: number | null = null;
  let monthFrom: number | null = null;
  let monthTo: number | null = null;
  if (reportUsesFilter(type, "month") && monthText === "rentang" && type === "tpk") {
    monthFrom = parseMonth(get("bulan_dari"));
    monthTo = parseMonth(get("bulan_sampai"));
    if (!monthFrom || !monthTo) return { error: "Pilih bulan awal dan bulan akhir untuk rentang bulan." };
    if (monthFrom > monthTo) return { error: "Bulan awal rentang tidak boleh melewati bulan akhir." };
    if (monthFrom === monthTo) {
      month = monthFrom;
      monthFrom = null;
      monthTo = null;
    }
  } else if (reportUsesFilter(type, "month") && monthText && monthText !== "rentang") {
    month = parseMonth(monthText);
    if (!month) return { error: "Bulan laporan tidak valid." };
  }

  if (type === "kesertaan-kb" && get("kader")) {
    month = null;
  }

  let cadreId = get("kader") || null;
  let teamId = get("tim") || null;
  if ((cadreId && !UUID_PATTERN.test(cadreId)) || (teamId && !UUID_PATTERN.test(teamId))) {
    return { error: "Filter kader atau tim tidak valid." };
  }
  if (!reportUsesFilter(type, "cadre")) cadreId = null;
  if (!reportUsesFilter(type, "team")) teamId = null;

  const rt = null;

  const filters: ReportFilters = { type, year: Number(yearText), month, monthFrom, monthTo, cadreId, teamId, rt };
  if (type === "kesertaan-kb" && !cadreId) {
    const has = (key: string) =>
      params instanceof URLSearchParams ? params.has(key) : params[key] !== undefined;
    const signer = (key: string) => get(key).replace(/\s+/g, " ").trim().slice(0, 100);
    if (has("nama_pkkbd")) filters.pkkbdSigner = signer("nama_pkkbd");
    if (has("nama_plkb")) filters.plkbSigner = signer("nama_plkb");
  }

  return filters;
}

export async function resolveReportFilters(
  supabase: SupabaseClient,
  params: URLSearchParams | Record<string, string | string[] | undefined>,
) {
  const periods = await loadPeriods(supabase);
  if (!periods) return { filters: parseReportFilters(params), periods: null };
  const requested = params instanceof URLSearchParams ? params.get("tahun") : params.tahun;
  const period = resolvePeriod(periods, requested);
  const year = String(period.year);
  let filters: ReturnType<typeof parseReportFilters>;
  if (params instanceof URLSearchParams) {
    const next = new URLSearchParams(params);
    next.set("tahun", year);
    filters = parseReportFilters(next);
  } else {
    filters = parseReportFilters({ ...params, tahun: year });
  }
  if (!("error" in filters) && !reportUsesFilter(filters.type, "cadre", period.structure)) filters.cadreId = null;
  return { filters, periods };
}

export function filtersToQuery(filters: ReportFilters) {
  const query = new URLSearchParams({ jenis: filters.type });
  if (reportUsesFilter(filters.type, "year")) query.set("tahun", String(filters.year));
  if (filters.monthFrom && filters.monthTo) {
    query.set("bulan", "rentang");
    query.set("bulan_dari", String(filters.monthFrom));
    query.set("bulan_sampai", String(filters.monthTo));
  } else if (filters.month && !(filters.type === "kesertaan-kb" && filters.cadreId)) {
    query.set("bulan", String(filters.month));
  }
  if (filters.cadreId) query.set("kader", filters.cadreId);
  if (filters.teamId) query.set("tim", filters.teamId);
  if (filters.rt) query.set("rt", filters.rt);
  if (filters.pkkbdSigner !== undefined) query.set("nama_pkkbd", filters.pkkbdSigner);
  if (filters.plkbSigner !== undefined) query.set("nama_plkb", filters.plkbSigner);
  return query;
}

export function tpkMonthLabel(filters: Pick<ReportFilters, "month" | "monthFrom" | "monthTo">) {
  if (filters.monthFrom && filters.monthTo) {
    return `${MONTH_NAMES[filters.monthFrom - 1]} - ${MONTH_NAMES[filters.monthTo - 1]}`;
  }
  if (filters.month) return MONTH_NAMES[filters.month - 1];
  return "";
}

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function dateText(value: unknown) {
  const valueText = text(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(valueText)) return valueText;
  const [year, month, day] = valueText.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function monthName(value: unknown) {
  const valueText = text(value);
  const match = valueText.match(/^\d{4}-(\d{2})-\d{2}/);
  if (!match) return valueText;
  return MONTH_NAMES[Number(match[1]) - 1] ?? valueText;
}

function one(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row) ?? null;
  return (value as Row) ?? null;
}

function periodRange(year: number, month: number | null, monthFrom: number | null = null, monthTo: number | null = null) {
  if (monthFrom && monthTo) {
    return {
      start: `${year}-${String(monthFrom).padStart(2, "0")}-01`,
      end: new Date(Date.UTC(year, monthTo, 0)).toISOString().slice(0, 10),
    };
  }
  if (month) {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const endDate = new Date(Date.UTC(year, month, 0));
    return { start, end: endDate.toISOString().slice(0, 10) };
  }
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

async function loadRegion(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("report_settings")
    .select("province, city, district, village, environment, rt_number")
    .limit(1)
    .maybeSingle();
  return {
    province: text(data?.province) || "Lampung",
    city: text(data?.city) || "Bandar Lampung",
    district: text(data?.district) || "Tanjung Senang",
    village: text(data?.village) || "Way Kandis",
    environment: text(data?.environment),
    rt: text(data?.rt_number),
  };
}

async function regionForCadre(
  supabase: SupabaseClient,
  cadreId: string | null,
  region: Awaited<ReturnType<typeof loadRegion>>,
  context: PeriodContext | null,
) {
  if (!cadreId) return { ...region, environment: "", rt: "" };
  if (context) {
    const cadre = cadreInfo(context, cadreId);
    return { ...region, environment: cadre?.environment ?? "", rt: cadre?.rt_number ?? "" };
  }
  const { data, error } = await supabase
    .from("cadres")
    .select("rt_number, environment")
    .eq("id", cadreId)
    .maybeSingle();
  if (error || !data) return { ...region, environment: "", rt: "" };
  return {
    ...region,
    environment: text(data.environment),
    rt: text(data.rt_number),
  };
}

async function loadSignatures(supabase: SupabaseClient): Promise<SignatureInfo[]> {
  const { data } = await supabase
    .from("signature_settings")
    .select("signer_type, signer_name, signer_position, storage_path")
    .eq("is_active", true);

  const order = ["kader_sub_ppkbd", "plkb"] as const;
  const signatures: SignatureInfo[] = [];
  for (const signerType of order) {
    const row = (data ?? []).find((item) => item.signer_type === signerType);
    if (!row) {
      signatures.push({
        signerType,
        name: "",
        position: signerType === "plkb" ? "PLKB" : "Kader Sub PPKBD",
      });
      continue;
    }
    const signature: SignatureInfo = {
      signerType,
      name: text(row.signer_name),
      position: text(row.signer_position),
    };
    const { data: file } = await supabase.storage.from("signatures").download(row.storage_path);
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const format = bytes[0] === 0x89 && bytes[1] === 0x50 ? "png" : bytes[0] === 0xff && bytes[1] === 0xd8 ? "jpg" : null;
      if (format) signature.image = { bytes, format };
    }
    signatures.push(signature);
  }
  return signatures;
}

async function namesForFilters(supabase: SupabaseClient, filters: ReportFilters, context: PeriodContext | null) {
  const labels: string[] = [];
  if (context) {
    const terms = periodTerms(context.structure);
    if (filters.cadreId) labels.push(`${terms.cadre}: ${context.cadreById.get(filters.cadreId)?.name || "-"}`);
    if (filters.teamId) labels.push(`${terms.teamShort}: ${context.teamById.get(filters.teamId)?.team_number || "-"}`);
    return labels;
  }
  if (filters.cadreId) {
    const { data } = await supabase.from("cadres").select("name").eq("id", filters.cadreId).maybeSingle();
    labels.push(`Kader: ${text(data?.name) || "-"}`);
  }
  if (filters.teamId) {
    const { data } = await supabase.from("tpk_teams").select("team_number").eq("id", filters.teamId).maybeSingle();
    labels.push(`Tim: ${text(data?.team_number) || "-"}`);
  }
  return labels;
}

function ageAtStartOfYear(birthDate: unknown, year: number) {
  const value = text(birthDate);
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [birthYear, birthMonth, birthDay] = value.slice(0, 10).split("-").map(Number);
  let age = year - birthYear;
  if (birthMonth > 1 || (birthMonth === 1 && birthDay > 1)) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

function ageGroupColumns(group: string, age: number | null) {
  const value = group.toLowerCase().replace(/\s+/g, "");
  const marked = {
    below20: value.includes("<20"),
    between: value.includes("20-30"),
    above30: value.includes(">30"),
  };
  if (!marked.below20 && !marked.between && !marked.above30 && age !== null) {
    marked.below20 = age < 20;
    marked.between = age >= 20 && age <= 30;
    marked.above30 = age > 30;
  }
  const shown = age === null ? "✓" : String(age);
  return {
    ageBelow20: marked.below20 ? shown : "",
    age20to30: marked.between ? shown : "",
    ageAbove30: marked.above30 ? shown : "",
  };
}

async function buildKb(supabase: SupabaseClient, filters: ReportFilters, context: PeriodContext | null) {
  const placements = context ? await loadFamilyAreas(supabase, filters.year) : null;
  const { rows: loaded, error } = await fetchAllRows<Row>((from, to) => {
    let query = supabase
      .from("sub_kb_records")
      .select(
        "*, family:sub_family_records!inner(husband_name, wife_name, wife_birth_date, rt_number, environment, cadre_id, is_pus, created_at, cadre:cadres(name, rt_number, environment))",
      )
      .eq("report_year", filters.year)
      .order("created_at")
      .order("id")
      .range(from, to);
    if (filters.cadreId && !context) query = query.eq("family.cadre_id", filters.cadreId);
    if (filters.rt) query = query.eq("family.rt_number", filters.rt);
    return query;
  });
  if (error) throw error;

  const rows: Row[] =
    context && placements
      ? loaded.flatMap((row) => {
          const family = one(row.family);
          if (!family) return [];
          const placement = familyPlacement(context, placements.get(String(row.family_id)));
          if (filters.cadreId && placement.cadre_id !== filters.cadreId) return [];
          return [{ ...row, family: { ...family, ...placement } }];
        })
      : loaded;

  const normalizeName = (value: unknown) => text(value).trim().replace(/\s+/g, " ").toLowerCase();
  const normalizeBirth = (value: unknown) => {
    const raw = text(value).trim().slice(0, 10);
    const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
    const local = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (local) return `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
    return "";
  };
  const identityKey = (husband: unknown, wife: unknown, cadre: unknown) =>
    [normalizeName(husband), normalizeName(wife), normalizeName(cadre)].join("|");

  // Urutan sumber disimpan sebagai hash agar identitas keluarga tidak tercantum di kode.
  const digest = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 16);
  const sourceByIdentity = new Map<string, { order: number; birth: string }[]>();
  for (const [order, key, birth] of kbSourceOrder as [number, string, string][]) {
    sourceByIdentity.set(key, [...(sourceByIdentity.get(key) ?? []), { order, birth }]);
  }

  const usedOrders = new Set<number>();
  const sourceOrder = new Map<Row, number>();
  for (const row of rows) {
    const family = one(row.family);
    const cadre = one(family?.cadre as Row | Row[] | null);
    const identity = identityKey(family?.husband_name, family?.wife_name, cadre?.name);
    const candidates = (sourceByIdentity.get(digest(identity)) ?? []).filter((item) => !usedOrders.has(item.order));
    if (candidates.length === 0) continue;
    const birth = normalizeBirth(family?.wife_birth_date);
    const birthKey = birth ? digest(`${identity}|${birth}`) : "";
    const match = candidates.find((item) => birthKey && item.birth === birthKey) ?? candidates[0];
    usedOrders.add(match.order);
    sourceOrder.set(row, match.order);
  }

  rows.sort((a, b) => {
    const orderA = sourceOrder.get(a);
    const orderB = sourceOrder.get(b);
    if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
    if (orderA !== undefined) return -1;
    if (orderB !== undefined) return 1;
    const fa = one(a.family);
    const fb = one(b.family);
    return (
      text(fa?.created_at).localeCompare(text(fb?.created_at)) ||
      text(a.created_at).localeCompare(text(b.created_at)) ||
      text(a.id).localeCompare(text(b.id))
    );
  });

  const formatRows = rows.map((row, index) => {
    const family = one(row.family);
    const age = ageAtStartOfYear(family?.wife_birth_date, filters.year);
    return {
      number: index + 1,
      husband: text(family?.husband_name).trim(),
      wife: text(family?.wife_name).trim(),
      pus: family?.is_pus !== false,
      ...ageGroupColumns(text(row.pus_age_group), age),
      months: MONTHS.map((month) => text(row[month.column]).trim()),
      reason: text(row.reason_not_kb).trim(),
      counseling: text(row.counseling).trim(),
      notes: text(row.notes).trim(),
    };
  });

  const legends = ["HAMIL", "IAS (INGIN ANAK SEGERA)", "IAT (INGIN ANAK TUNDA)", "TIA (TIDAK INGIN ANAK)"];
  const methods = [
    { label: "IUD (I)", code: "I" },
    { label: "MOW (OW)", code: "OW" },
    { label: "MOP (OP)", code: "OP" },
    { label: "IMPLAN (IP)", code: "IP" },
    { label: "SUNTIK (S)", code: "S" },
    { label: "PIL (P)", code: "P" },
    { label: "KONDOM (K)", code: "K" },
  ];
  const formatSummary = methods.map((method, index) => ({
    label: method.label,
    counts: MONTHS.map((month) =>
      rows.filter((row) => text(row[month.column]).trim().toUpperCase() === method.code).length,
    ) as (number | "")[],
    legend: legends[index] ?? "",
  }));
  const columns = [
    { key: "no", label: "No", width: 28, align: "center" as const },
    { key: "rt", label: "RT", width: 34, align: "center" as const },
    { key: "env", label: "Lingkungan", width: 70 },
    { key: "husband", label: "Nama Suami", width: 100 },
    { key: "wife", label: "Nama Istri", width: 100 },
    { key: "age", label: "Kelompok Umur PUS", width: 55, align: "center" as const },
    ...MONTHS.map((month) => ({ key: month.column, label: month.short.toUpperCase(), width: 27, align: "center" as const })),
    { key: "reason", label: "Alasan Tidak KB", width: 52, align: "center" as const },
    { key: "counseling", label: "Penyuluhan", width: 75 },
    { key: "notes", label: "Keterangan", width: 75 },
  ];

  const dataRows = rows.map((row, index) => {
    const family = one(row.family);
    return [
      index + 1,
      text(family?.rt_number),
      text(family?.environment),
      text(family?.husband_name),
      text(family?.wife_name),
      text(row.pus_age_group),
      ...MONTHS.map((month) => text(row[month.column]).trim()),
      text(row.reason_not_kb),
      text(row.counseling),
      text(row.notes),
    ];
  });

  const summaryRows = KB_CODES.map((code) => [
    code.value,
    KB_CODE_NAMES[code.value],
    ...MONTHS.map(
      (month) => rows.filter((row) => text(row[month.column]).trim().toUpperCase() === code.value).length,
    ),
  ]);
  summaryRows.push([
    "",
    "Jumlah peserta KB",
    ...MONTHS.map(
      (month) =>
        rows.filter((row) => KB_CODES.some((code) => code.value === text(row[month.column]).trim().toUpperCase())).length,
    ),
  ]);
  summaryRows.push([
    "",
    "Belum terisi",
    ...MONTHS.map((month) => rows.filter((row) => !text(row[month.column]).trim()).length),
  ]);

  const reasonRows = ["HAMIL", "IAS", "IAT", "TIA"].map((reason) => [
    reason,
    rows.filter((row) => text(row.reason_not_kb).trim().toUpperCase() === reason).length,
  ]);

  const tables: ReportTable[] = [{ columns, rows: dataRows }];
  const summary: ReportTable[] = [
    {
      title: "Rekapitulasi metode kontrasepsi per bulan",
      columns: [
        { key: "code", label: "Kode", width: 40, align: "center" },
        { key: "method", label: "Metode", width: 110 },
        ...MONTHS.map((month) => ({ key: month.column, label: month.short.toUpperCase(), width: 36, align: "center" as const })),
      ],
      rows: summaryRows,
    },
    {
      title: "Rekapitulasi alasan tidak KB",
      columns: [
        { key: "reason", label: "Alasan", width: 100 },
        { key: "count", label: "Jumlah", width: 60, align: "center" },
      ],
      rows: reasonRows,
    },
  ];

  if (!filters.cadreId) {
    return {
      tables,
      summary,
      count: rows.length,
      ppkbdFormat: {
        ...buildPpkbdFormat(rows, filters),
        ...(periodTerms(context?.structure).isNew ? { leaderLabel: periodTerms(context?.structure).leader } : {}),
      },
    };
  }

  return {
    tables,
    summary,
    count: rows.length,
    kbFormat: { year: filters.year, rows: formatRows, summary: formatSummary },
  };
}

function areaLabel(rtValue: unknown, environmentValue: unknown, fallback: string) {
  const rt = text(rtValue).trim();
  const environment = text(environmentValue).trim();
  const parts: string[] = [];
  if (rt) parts.push(/^rt\b/i.test(rt) ? rt : `RT ${rt}`);
  if (environment) parts.push(/^lk\b/i.test(environment) ? environment : `LK ${environment}`);
  return parts.length ? parts.join(" / ") : fallback;
}

function ageGroupOf(group: string, age: number | null): "below20" | "between" | "above30" | null {
  const value = group.toLowerCase().replace(/\s+/g, "");
  if (value.includes("<20")) return "below20";
  if (value.includes("20-30")) return "between";
  if (value.includes(">30")) return "above30";
  if (age === null) return null;
  if (age < 20) return "below20";
  if (age <= 30) return "between";
  return "above30";
}

const PPKBD_METHODS = ["I", "OW", "OP", "IP", "S", "P", "K"];
const PPKBD_REASONS = ["HAMIL", "IAS", "IAT", "TIA"];

function buildPpkbdFormat(rows: Row[], filters: ReportFilters) {
  let month = filters.month;
  if (!month) {
    for (let index = MONTHS.length - 1; index >= 0; index -= 1) {
      if (rows.some((row) => text(row[MONTHS[index].column]).trim())) {
        month = index + 1;
        break;
      }
    }
  }
  const monthColumn = month ? MONTHS[month - 1].column : null;

  type Group = {
    area: string;
    sortName: string;
    pus: number;
    ageBelow20: number;
    age20to30: number;
    ageAbove30: number;
    methods: number[];
    reasons: number[];
  };
  const groups = new Map<string, Group>();

  for (const row of rows) {
    const family = one(row.family);
    const cadre = one(family?.cadre as Row | Row[] | null);
    const cadreId = text(family?.cadre_id) || (family?.area_id ? `area-${text(family.area_id)}` : "tanpa-kader");
    const cadreName = text(cadre?.name).trim() || "Tanpa kader";
    let group = groups.get(cadreId);
    if (!group) {
      const rt = text(cadre?.rt_number).trim() || text(family?.rt_number).trim();
      const environment = text(cadre?.environment).trim() || text(family?.environment).trim();
      group = {
        area: areaLabel(rt, environment, cadreName),
        sortName: cadreName,
        pus: 0,
        ageBelow20: 0,
        age20to30: 0,
        ageAbove30: 0,
        methods: PPKBD_METHODS.map(() => 0),
        reasons: PPKBD_REASONS.map(() => 0),
      };
      groups.set(cadreId, group);
    }

    if (family?.is_pus !== false) {
      group.pus += 1;
      const ageGroup = ageGroupOf(text(row.pus_age_group), ageAtStartOfYear(family?.wife_birth_date, filters.year));
      if (ageGroup === "below20") group.ageBelow20 += 1;
      if (ageGroup === "between") group.age20to30 += 1;
      if (ageGroup === "above30") group.ageAbove30 += 1;
    }

    if (monthColumn) {
      const code = text(row[monthColumn]).trim().toUpperCase();
      const methodIndex = PPKBD_METHODS.indexOf(code);
      if (methodIndex >= 0) group.methods[methodIndex] += 1;
    }

    const reason = text(row.reason_not_kb).trim().toUpperCase();
    const reasonIndex = PPKBD_REASONS.indexOf(reason);
    if (reasonIndex >= 0) group.reasons[reasonIndex] += 1;
  }

  const sorted = [...groups.values()].sort((a, b) => a.sortName.localeCompare(b.sortName, "id"));
  return {
    month,
    monthLabel: month ? MONTH_NAMES[month - 1] : "",
    ppkbdName: "Way Kandis",
    rows: sorted.map((group, index) => ({
      number: index + 1,
      area: group.area,
      pus: group.pus,
      ageBelow20: group.ageBelow20,
      age20to30: group.age20to30,
      ageAbove30: group.ageAbove30,
      methods: group.methods,
      reasons: group.reasons,
      notes: "",
    })),
  };
}

async function buildDataKerja(supabase: SupabaseClient, filters: ReportFilters, context: PeriodContext | null) {
  const placements = context ? await loadFamilyAreas(supabase, filters.year) : null;
  const { rows: loaded, error } = await fetchAllRows<Row>((from, to) => {
    let query = supabase
      .from("sub_family_records")
      .select("*, cadre:cadres(name), kb:sub_kb_records(report_year, pus_age_group, reason_not_kb, jan, feb, mar, apr, mei, jun, jul, ags, sep, okt, nov, des)")
      .order("wife_name")
      .order("id")
      .range(from, to);
    if (filters.cadreId && !context) query = query.eq("cadre_id", filters.cadreId);
    if (filters.rt) query = query.eq("rt_number", filters.rt);
    return query;
  });
  if (error) throw error;

  const rows: Row[] =
    context && placements
      ? loaded.flatMap((row) => {
          const id = String(row.id);
          if (!placements.has(id)) return [];
          const placement = familyPlacement(context, placements.get(id));
          if (filters.cadreId && placement.cadre_id !== filters.cadreId) return [];
          return [{ ...row, ...placement }];
        })
      : loaded;

  const monthColumn = filters.month ? MONTHS[filters.month - 1].column : null;
  const statusOf = (row: Row) => {
    const records = (row.kb as Row[] | null) ?? [];
    const record = records.find((item) => Number(item.report_year) === filters.year);
    if (!record) return "Belum ada catatan";
    const columns = monthColumn ? [monthColumn] : [...MONTHS].reverse().map((month) => month.column);
    const code = columns.map((column) => text(record[column]).trim()).find(Boolean);
    if (code) return `Peserta KB (${code})`;
    if (text(record.reason_not_kb)) return `Bukan peserta KB (${text(record.reason_not_kb)})`;
    return "Belum terisi";
  };

  const table: ReportTable = {
    columns: [
      { key: "no", label: "No", width: 30, align: "center" },
      { key: "cadre", label: "Nama Kader", width: 110 },
      { key: "husband", label: "Nama KK", width: 120 },
      { key: "wife", label: "Nama Istri", width: 120 },
      { key: "birth", label: "Tanggal Lahir Istri", width: 80, align: "center" },
      { key: "rt", label: "RT", width: 40, align: "center" },
      { key: "pus", label: "PUS", width: 40, align: "center" },
      { key: "status", label: "Status Kesertaan KB", width: 120 },
    ],
    rows: rows.map((row, index) => [
      index + 1,
      text(one(row.cadre)?.name),
      text(row.husband_name),
      text(row.wife_name),
      dateText(row.wife_birth_date),
      text(row.rt_number),
      row.is_pus ? "Ya" : "Tidak",
      statusOf(row),
    ]),
  };

  const byCadre = new Map<string, { total: number; pus: number; peserta: number }>();
  for (const row of rows) {
    const cadre = text(one(row.cadre)?.name) || "Tanpa kader";
    const entry = byCadre.get(cadre) ?? { total: 0, pus: 0, peserta: 0 };
    entry.total += 1;
    if (row.is_pus) entry.pus += 1;
    if (statusOf(row).startsWith("Peserta KB")) entry.peserta += 1;
    byCadre.set(cadre, entry);
  }

  return {
    tables: [table],
    summary: [
      {
        title: "Rekapitulasi per kader",
        columns: [
          { key: "cadre", label: "Kader", width: 160 },
          { key: "total", label: "Jumlah Keluarga", width: 90, align: "center" as const },
          { key: "pus", label: "PUS", width: 70, align: "center" as const },
          { key: "peserta", label: "Peserta KB", width: 80, align: "center" as const },
        ],
        rows: [...byCadre.entries()].sort(([a], [b]) => a.localeCompare(b, "id")).map(([cadre, value]) => [cadre, value.total, value.pus, value.peserta]),
      },
    ],
    count: rows.length,
  };
}

async function buildTpk(supabase: SupabaseClient, filters: ReportFilters, context: PeriodContext | null) {
  const range = periodRange(filters.year, filters.month, filters.monthFrom, filters.monthTo);
  const { rows, error } = await fetchAllRows<Row>((from, to) => {
    let query = supabase
      .from("tpk_assistance_records")
      .select("*, team:tpk_teams(team_number), cadre:cadres(name)")
      .gte("reporting_date", range.start)
      .lte("reporting_date", range.end)
      .order("reporting_date")
      .order("id")
      .range(from, to);
    if (filters.teamId) query = query.eq("team_id", filters.teamId);
    if (filters.cadreId) query = query.eq("cadre_id", filters.cadreId);
    return query;
  });
  if (error) throw error;
  if (context) {
    for (const row of rows) {
      const team = context.teamById.get(String(row.team_id));
      if (team) row.team = { team_number: team.team_number };
      row.cadre = cadreInfo(context, row.cadre_id);
    }
  }

  const terms = periodTerms(context?.structure);
  const areaOf = (row: Row) => {
    const team = context?.teamById.get(String(row.team_id));
    return context && team ? summarizeAreas(team.area_ids ?? [], context.areaById).label : "";
  };
  const table: ReportTable = {
    columns: [
      { key: "no", label: "No", width: 28, align: "center" },
      { key: "date", label: "Bulan", width: 62, align: "center" },
      ...(terms.isNew
        ? [
            { key: "team", label: terms.team, width: 110 },
            { key: "area", label: "RT / LK", width: 80 },
          ]
        : [{ key: "team", label: "Tim", width: 45, align: "center" as const }]),
      { key: "target", label: "Sasaran", width: 80 },
      { key: "targetCount", label: "Jumlah Sasaran", width: 55, align: "center" },
      { key: "risk", label: "Beresiko Stunting", width: 55, align: "center" },
      { key: "assisted", label: "Didampingi", width: 55, align: "center" },
      { key: "intervention", label: "Pendampingan / Intervensi", width: 150 },
      { key: "frequency", label: "Frekuensi", width: 60 },
      { key: "funding", label: "Sumber Pendanaan", width: 80 },
      { key: "actor", label: "Pelaku", width: 80 },
      { key: "notes", label: "Keterangan", width: 90 },
    ],
    rows: rows.map((row, index) => [
      index + 1,
      monthName(row.reporting_date),
      text(one(row.team)?.team_number),
      ...(terms.isNew ? [areaOf(row)] : []),
      text(row.target),
      Number(row.target_count ?? 0),
      Number(row.at_risk_count ?? 0),
      Number(row.assisted_count ?? 0),
      text(row.intervention),
      text(row.frequency),
      text(row.funding_source),
      text(row.assistance_actor),
      text(row.notes),
    ]),
  };

  const groups = new Map<string, { records: number; target: number; risk: number; assisted: number }>();
  for (const row of rows) {
    const key = `${teamLabel(context?.structure, text(one(row.team)?.team_number) || "-")} · ${text(row.target) || "-"}`;
    const entry = groups.get(key) ?? { records: 0, target: 0, risk: 0, assisted: 0 };
    entry.records += 1;
    entry.target += Number(row.target_count ?? 0);
    entry.risk += Number(row.at_risk_count ?? 0);
    entry.assisted += Number(row.assisted_count ?? 0);
    groups.set(key, entry);
  }

  return {
    tables: [table],
    summary: [
      {
        title: terms.isNew ? "Rekapitulasi berdasarkan pendamping KRS dan sasaran" : "Rekapitulasi berdasarkan tim dan sasaran",
        columns: [
          { key: "group", label: terms.isNew ? "Pendamping KRS dan Sasaran" : "Tim dan Sasaran", width: 220 },
          { key: "records", label: "Jumlah Catatan", width: 80, align: "center" as const },
          { key: "target", label: "Jumlah Sasaran", width: 80, align: "center" as const },
          { key: "risk", label: "Beresiko Stunting", width: 90, align: "center" as const },
          { key: "assisted", label: "Didampingi", width: 80, align: "center" as const },
        ],
        rows: [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, "id", { numeric: true })).map(([key, value]) => [key, value.records, value.target, value.risk, value.assisted]),
      },
    ],
    count: rows.length,
  };
}

async function buildAcceptors(supabase: SupabaseClient, filters: ReportFilters, context: PeriodContext | null) {
  const range = periodRange(filters.year, filters.month);
  const { rows, error } = await fetchAllRows<Row>((from, to) => {
    let query = supabase
      .from("acceptors")
      .select("*, cadre:cadres(name)")
      .order("acceptor_name")
      .order("id")
      .range(from, to);
    if (context) query = query.eq("period_year", filters.year);
    if (filters.cadreId) query = query.eq("cadre_id", filters.cadreId);
    return query;
  });
  if (error) throw error;
  if (context) {
    for (const row of rows) row.cadre = cadreInfo(context, row.cadre_id);
  }

  const included = rows.filter((row) => {
    const date = text(row.installation_date);
    if (context) return !filters.month || Number(date.slice(5, 7)) === filters.month;
    return Boolean(date) && date >= range.start && date <= range.end;
  });
  const undatedCount = context && !filters.month ? 0 : rows.filter((row) => !text(row.installation_date)).length;

  const table: ReportTable = {
    columns: [
      { key: "no", label: "No", width: 30, align: "center" },
      { key: "cadre", label: "Nama Kader", width: 110 },
      { key: "name", label: "Nama Akseptor", width: 120 },
      { key: "nik", label: "NIK", width: 105 },
      { key: "age", label: "Usia", width: 35, align: "center" },
      { key: "children", label: "Jumlah Anak", width: 45, align: "center" },
      { key: "husband", label: "Nama Suami", width: 110 },
      { key: "method", label: "Alat Kontrasepsi", width: 100 },
      { key: "location", label: "Tempat Pemasangan", width: 100 },
      { key: "date", label: "Tanggal Pemasangan", width: 75, align: "center" },
    ],
    rows: included.map((row, index) => [
      index + 1,
      text(one(row.cadre)?.name),
      text(row.acceptor_name),
      text(row.nik),
      text(row.age),
      text(row.children_count),
      text(row.husband_name),
      text(row.contraceptive_method),
      text(row.installation_location),
      dateText(row.installation_date) || "Belum tercatat",
    ]),
  };

  const methods = new Map<string, number>();
  for (const row of included) {
    const method = text(row.contraceptive_method) || "Tidak tercatat";
    methods.set(method, (methods.get(method) ?? 0) + 1);
  }

  return {
    tables: [table],
    summary: [
      {
        title: "Rekapitulasi berdasarkan metode kontrasepsi",
        columns: [
          { key: "method", label: "Metode", width: 200 },
          { key: "count", label: "Jumlah", width: 70, align: "center" as const },
        ],
        rows: [
          ...[...methods.entries()].sort(([a], [b]) => a.localeCompare(b, "id")).map(([method, count]) => [method, count]),
          ["Jumlah akseptor pada periode", included.length],
          ...(context && !filters.month ? [] : [["Akseptor tanpa tanggal pemasangan (tidak masuk periode)", undatedCount]]),
        ],
      },
    ],
    count: included.length,
  };
}

const titles: Record<ReportFilters["type"], string> = {
  "kesertaan-kb": "LAPORAN SUB PPKBD",
  tpk: "LAPORAN PENDAMPINGAN TIM PENDAMPING KELUARGA",
  akseptor: "LAPORAN DATA AKSEPTOR KB",
  "data-kerja": "LAPORAN DATA KERJA SUB PPKBD",
};

const newTitles: Record<ReportFilters["type"], string> = {
  "kesertaan-kb": "LAPORAN KB DAN DALDUK",
  tpk: "LAPORAN PENDAMPINGAN KRS",
  akseptor: "LAPORAN DATA AKSEPTOR KB",
  "data-kerja": "LAPORAN DATA KERJA KB DAN DALDUK",
};

export async function buildReport(supabase: SupabaseClient, requested: ReportFilters): Promise<ReportDocument> {
  const filters = { ...requested };
  const periods = await loadPeriods(supabase);
  if (periods && !periods.periods.some((item) => item.year === filters.year)) {
    throw new Error(`Periode ${filters.year} tidak tersedia.`);
  }
  const context = periods ? await loadPeriodContext(supabase, filters.year) : null;
  const terms = periodTerms(context?.structure);
  const reportTitles = terms.isNew ? newTitles : titles;
  if (!reportUsesFilter(filters.type, "cadre", context?.structure)) filters.cadreId = null;
  const [region, signatures, filterLabels] = await Promise.all([
    loadRegion(supabase),
    context ? periodSignatures(supabase, filters, context) : loadSignatures(supabase),
    namesForFilters(supabase, filters, context),
  ]);

  let content: {
    tables: ReportTable[];
    summary: ReportTable[];
    count: number;
    kbFormat?: ReportDocument["kbFormat"];
    ppkbdFormat?: ReportDocument["ppkbdFormat"];
  };
  switch (filters.type) {
    case "kesertaan-kb":
      content = await buildKb(supabase, filters, context);
      break;
    case "data-kerja":
      content = await buildDataKerja(supabase, filters, context);
      break;
    case "tpk":
      content = await buildTpk(supabase, filters, context);
      break;
    case "akseptor":
      content = await buildAcceptors(supabase, filters, context);
      break;
  }

  const rangeLabel = filters.type === "tpk" ? tpkMonthLabel(filters) : filters.month ? MONTH_NAMES[filters.month - 1] : "";
  const period = !reportUsesFilter(filters.type, "year")
    ? ""
    : rangeLabel && reportUsesFilter(filters.type, "month")
      ? `${rangeLabel} ${filters.year}`
      : `Tahun ${filters.year}`;

  const ppkbdReport = filters.type === "kesertaan-kb" && !filters.cadreId;
  let reportSignatures =
    filters.type === "kesertaan-kb" && !context ? await kbSignatures(supabase, filters, signatures, filterLabels) : signatures;
  if (ppkbdReport) {
    reportSignatures = reportSignatures.map((signature) => {
      if (signature.signerType === "kader_sub_ppkbd") {
        if (context) {
          if (filters.pkkbdSigner === undefined) return signature;
          const same = filters.pkkbdSigner.toLowerCase() === signature.name.trim().toLowerCase();
          return same
            ? { ...signature, name: filters.pkkbdSigner }
            : { ...signature, name: filters.pkkbdSigner, nip: undefined, image: undefined };
        }
        return { ...signature, name: filters.pkkbdSigner ?? "Tri Murtini", position: "PPKBD", image: undefined };
      }
      if (filters.plkbSigner === undefined) return signature;
      const samePerson = filters.plkbSigner.toLowerCase() === signature.name.trim().toLowerCase();
      return samePerson
        ? { ...signature, name: filters.plkbSigner }
        : { ...signature, name: filters.plkbSigner, nip: undefined, image: undefined };
    });
  }

  return {
    type: filters.type,
    structure: context?.structure,
    title: ppkbdReport
      ? `LAPORAN ${terms.leader.toUpperCase()} ${filters.year}`
      : filters.type === "kesertaan-kb"
        ? `${reportTitles[filters.type]} ${filters.year}`
        : reportTitles[filters.type],
    kbFormat: content.kbFormat,
    ppkbdFormat: content.ppkbdFormat,
    period,
    region: terms.isNew && filters.type === "tpk" && filters.teamId && context
      ? (() => {
          const area = summarizeAreas(context.teamById.get(filters.teamId)?.area_ids ?? [], context.areaById);
          return { ...region, environment: area.environment, rt: area.rt_number };
        })()
      : await regionForCadre(supabase, filters.cadreId, region, context),
    filters: [...filterLabels, `Jumlah data: ${content.count.toLocaleString("id-ID")}`],
    tables: content.tables,
    summary: content.summary,
    landscape: true,
    signatures: reportSignatures,
  };
}

async function loadPublicImage(fileName: string) {
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", fileName));
    return { bytes: new Uint8Array(bytes), format: "png" as const };
  } catch {
    return undefined;
  }
}

async function loadSignatureImage(supabase: SupabaseClient, storagePath: string | null | undefined) {
  if (!storagePath) return undefined;
  if (storagePath.startsWith("public:")) {
    const fileName = storagePath.slice("public:".length);
    return /^[a-z0-9-]+\.png$/.test(fileName) ? loadPublicImage(fileName) : undefined;
  }
  const { data: file } = await supabase.storage.from("signatures").download(storagePath);
  if (!file) return undefined;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = bytes[0] === 0x89 && bytes[1] === 0x50 ? ("png" as const) : bytes[0] === 0xff && bytes[1] === 0xd8 ? ("jpg" as const) : null;
  return format ? { bytes, format } : undefined;
}

async function periodSignatures(
  supabase: SupabaseClient,
  filters: ReportFilters,
  context: PeriodContext,
): Promise<SignatureInfo[]> {
  const ppkbd = context.officials.find((item) => item.role === "ppkbd");
  const plkb = context.officials.find((item) => item.role === "plkb");
  const cadre = filters.cadreId ? context.cadreById.get(filters.cadreId) : undefined;
  const terms = periodTerms(context.structure);
  const assistant = terms.isNew && filters.type === "tpk" && filters.teamId ? context.teamById.get(filters.teamId) : undefined;

  let left: SignatureInfo;
  if (assistant) {
    left = { signerType: "kader_sub_ppkbd", name: assistant.team_number, position: terms.team };
  } else if (filters.cadreId) {
    left = {
      signerType: "kader_sub_ppkbd",
      name: cadre?.name ?? "",
      position: terms.cadreTitle,
      image: await loadSignatureImage(supabase, cadre?.signature_path),
    };
  } else {
    left = {
      signerType: "kader_sub_ppkbd",
      name: ppkbd?.name ?? "",
      position: ppkbd?.position || terms.leader,
      nip: ppkbd?.nip || undefined,
      image: await loadSignatureImage(supabase, ppkbd?.signature_path),
    };
  }

  return [
    left,
    {
      signerType: "plkb",
      name: plkb?.name ?? "",
      position: plkb?.position || "PLKB",
      nip: plkb?.nip || undefined,
      image: await loadSignatureImage(supabase, plkb?.signature_path),
    },
  ];
}

async function kbSignatures(
  supabase: SupabaseClient,
  filters: ReportFilters,
  signatures: SignatureInfo[],
  filterLabels: string[],
): Promise<SignatureInfo[]> {
  const result = signatures.map((signature) => ({ ...signature }));
  let cadreName = "";
  if (filters.cadreId) {
    const { data } = await supabase.from("cadres").select("name").eq("id", filters.cadreId).maybeSingle();
    cadreName = text(data?.name).trim();
  } else {
    const label = filterLabels.find((item) => item.startsWith("Kader: "));
    if (label) cadreName = label.slice("Kader: ".length).trim();
  }

  const cadre = result.find((item) => item.signerType === "kader_sub_ppkbd");
  if (cadre && cadreName) {
    const configuredForSameCadre = cadre.name.trim().toLowerCase() === cadreName.toLowerCase();
    if (!configuredForSameCadre) {
      cadre.name = cadreName;
      cadre.image = undefined;
    }
    if (!cadre.image && cadreName.toLowerCase() === "ana raufa") {
      cadre.image = await loadPublicImage("tanda-tangan-ana-raufa.png");
    }
  }

  const plkb = result.find((item) => item.signerType === "plkb");
  if (plkb && !plkb.name) {
    plkb.name = "Jhon Carnegie, S. Kom.";
    plkb.nip = "198003232011011005";
    if (!plkb.image) plkb.image = await loadPublicImage("tanda-tangan-plkb.png");
  } else if (plkb && /jhon\s+carnegie/i.test(plkb.name) && !plkb.nip) {
    plkb.nip = "198003232011011005";
  }

  return result;
}
