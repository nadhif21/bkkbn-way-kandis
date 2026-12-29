import { KRS_TARGETS, MONTH_OPTIONS, MONTHS } from "@/lib/modules/definitions";
import type { FieldDefinition, ModuleDefinition } from "@/lib/modules/types";
import { periodTerms } from "./shared";

export function krsMonthValue(value: unknown) {
  const text = String(value ?? "").trim();
  const dateMatch = text.match(/^\d{4}-(\d{2})-\d{2}/);
  if (dateMatch) {
    const month = Number(dateMatch[1]);
    return month >= 1 && month <= 12 ? String(month) : "";
  }
  if (/^(1[0-2]|[1-9])$/.test(text)) return String(Number(text));
  return "";
}

export function krsReportingDate(monthValue: unknown, year: number) {
  const month = Number(krsMonthValue(monthValue));
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function monthLabel(value: unknown) {
  const month = Number(krsMonthValue(value));
  return MONTHS[month - 1]?.label ?? String(value ?? "");
}

export function monthFormValues(fields: FieldDefinition[], values: Record<string, string>) {
  const next = { ...values };
  for (const field of fields) {
    if (field.type === "month") next[field.name] = krsMonthValue(next[field.name]);
  }
  return next;
}

export function applyMonthDates(
  fields: FieldDefinition[],
  values: Record<string, unknown>,
  errors: Record<string, string>,
  year: number | null,
) {
  for (const field of fields) {
    if (field.type !== "month" || errors[field.name]) continue;
    const date = year ? krsReportingDate(values[field.name], year) : null;
    if (!date) {
      errors[field.name] = year ? `${field.label} harus dipilih.` : "Periode belum tersedia.";
      continue;
    }
    values[field.name] = date;
  }
}

const krsFields: FieldDefinition[] = [
  { name: "reporting_date", label: "Bulan", type: "month", required: true, options: MONTH_OPTIONS, list: true },
  { name: "team_id", label: "Nama", type: "reference", reference: "tpk_teams", required: true, list: true },
  { name: "target", label: "Sasaran", type: "select", required: true, options: KRS_TARGETS, list: true, searchable: true },
  { name: "target_count", label: "Jumlah Sasaran", type: "integer", min: 0, required: true, list: true },
  { name: "at_risk_count", label: "Jumlah Beresiko Stunting", type: "integer", min: 0, required: true, list: true },
  { name: "assisted_count", label: "Jumlah Mendapat Pendampingan", type: "integer", min: 0, required: true, list: true },
  { name: "intervention", label: "Pendampingan / Intervensi Yang Diberikan", type: "text", required: true, maxLength: 2000, list: true, searchable: true },
  {
    name: "frequency",
    label: "Frekuensi",
    type: "select",
    required: true,
    options: [{ value: "Bulan", label: "Bulan" }],
    defaultValue: "Bulan",
    list: true,
  },
  { name: "funding_source", label: "Sumber Pendanaan Untuk Intervensi", type: "text", required: true, maxLength: 200, list: true, searchable: true },
  { name: "assistance_actor", label: "Pelaku Pendampingan", type: "text", required: true, maxLength: 200, list: true, searchable: true },
  {
    name: "data_source",
    label: "Sumber Data",
    type: "select",
    required: true,
    options: [{ value: "langsung", label: "langsung" }],
    defaultValue: "langsung",
    list: true,
  },
  { name: "notes", label: "Keterangan", type: "text", required: true, maxLength: 2000, list: true, searchable: true },
];

export function periodModule(definition: ModuleDefinition, structure?: unknown): ModuleDefinition {
  const terms = periodTerms(structure);
  if (definition.key === "families") {
    return {
      ...definition,
      title: terms.isNew ? `Data Kerja ${terms.cadreGroup}` : definition.title,
      fields: [
        {
          name: "area_id",
          label: "RT / LK",
          type: "reference",
          reference: "areas",
          list: true,
          help: terms.isNew
            ? `${terms.cadre} mengikuti kader yang ditugaskan pada RT/LK ini di periode tersebut.`
            : "Kader pendamping mengikuti kader yang ditugaskan pada RT/LK ini di periode tersebut.",
        },
        ...definition.fields.filter((field) => !["cadre_id", "environment", "rt_number"].includes(field.name)),
      ],
    };
  }
  if (definition.key === "kb") {
    return {
      ...definition,
      fields: definition.fields.filter((field) => field.name !== "report_year"),
    };
  }
  if (terms.isNew && definition.key === "tpk") {
    return {
      ...definition,
      title: terms.assistanceTitle,
      singular: "catatan pendampingan KRS",
      description: "Catatan pendampingan kelompok sasaran oleh Pendamping KRS.",
      fields: krsFields,
    };
  }
  if (terms.isNew && definition.key === "acceptors") {
    return {
      ...definition,
      description: `Data akseptor ${terms.cadreGroup} Kelurahan Way Kandis.`,
      fields: definition.fields.map((field) => (field.name === "cadre_id" ? { ...field, label: terms.cadre } : field)),
    };
  }
  if (terms.isNew && definition.key === "cadres") {
    return {
      ...definition,
      title: `Master Data ${terms.cadre}`,
      description: `Daftar ${terms.cadre} beserta wilayah RT/LK yang ditugaskan pada periode ini.`,
    };
  }
  if (terms.isNew && definition.key === "tpk-teams") {
    return {
      ...definition,
      title: `Master Data ${terms.team}`,
      singular: terms.team,
      description: `Daftar ${terms.team} per orang beserta wilayah RT/LK yang ditugaskan pada periode ini.`,
    };
  }
  return definition;
}

export function usesPeriod(key: string) {
  return ["tpk", "acceptors", "families", "kb"].includes(key);
}
