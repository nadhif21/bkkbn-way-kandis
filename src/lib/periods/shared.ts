export type PeriodStructure = "legacy" | "pendamping";

export type Period = {
  year: number;
  is_active: boolean;
  source_year: number | null;
  structure?: PeriodStructure;
};

export function parseStructure(value: unknown): PeriodStructure {
  return value === "pendamping" ? "pendamping" : "legacy";
}

export function isNewStructure(value: unknown) {
  return value === "pendamping";
}

const LEGACY_TERMS = {
  isNew: false,
  cadreField: "Sub PPKBD",
  cadreGroup: "SUB PPKBD",
  cadreTitle: "Kader Sub PPKBD",
  cadre: "Kader",
  assistance: "TPK",
  assistanceTitle: "Pendampingan TPK",
  team: "Tim TPK",
  teamShort: "Tim",
  leader: "PPKBD",
};

const NEW_TERMS: typeof LEGACY_TERMS = {
  isNew: true,
  cadreField: "KB dan Dalduk",
  cadreGroup: "KB dan Dalduk",
  cadreTitle: "Kader KB dan Dalduk",
  cadre: "Kader KB dan Dalduk",
  assistance: "Pendampingan KRS",
  assistanceTitle: "Pendampingan KRS",
  team: "Pendamping KRS",
  teamShort: "Pendamping KRS",
  leader: "Ketua Tam",
};

export type PeriodTerms = typeof LEGACY_TERMS;

export function periodTerms(structure: unknown): PeriodTerms {
  return isNewStructure(structure) ? NEW_TERMS : LEGACY_TERMS;
}

export function roleLabel(structure: unknown, role: "ppkbd" | "plkb") {
  return role === "plkb" ? "PLKB" : periodTerms(structure).leader;
}

export function adaptCadreType(value: string, structure: unknown) {
  const terms = periodTerms(structure);
  const normalized = normalizeName(value);
  if (!normalized || normalized === "sub ppkbd" || normalized === "kb dan dalduk") return terms.cadreField;
  return value;
}

export function adaptPosition(value: string, role: "ppkbd" | "plkb", structure: unknown) {
  const normalized = normalizeName(value);
  if (role === "ppkbd" && (!normalized || normalized === "ppkbd" || normalized === "ketua tam")) return roleLabel(structure, role);
  return value || roleLabel(structure, role);
}

export function teamLabel(structure: unknown, value: string) {
  return isNewStructure(structure) ? value : `Tim ${value}`;
}

export function assignedAreaIds(row: { area_id?: string | null; area_ids?: string[] | null }) {
  if (row.area_ids && row.area_ids.length > 0) return row.area_ids;
  return row.area_id ? [row.area_id] : [];
}

export function summarizeAreas(ids: string[], areaById: Map<string, Area>) {
  const areas = ids.map((id) => areaById.get(id)).filter((area): area is Area => Boolean(area)).sort(compareAreas);
  const groups = new Map<string, string[]>();
  for (const area of areas) {
    const rts = groups.get(area.environment) ?? [];
    if (area.rt_number) rts.push(area.rt_number);
    groups.set(area.environment, rts);
  }
  const list = [...groups.entries()].map(([environment, rts]) => ({ environment, rt_number: rts.join("/") }));
  return {
    rt_number: list.map((item) => item.rt_number).filter(Boolean).join(", "),
    environment: list.map((item) => item.environment).filter(Boolean).join(", "),
    label: list.map((item) => areaLabel(item.rt_number, item.environment)).join(", "),
  };
}

export type Area = { id: string; rt_number: string; environment: string };

export type PeriodCadre = {
  cadre_id: string;
  period_year: number;
  name: string;
  phone: string | null;
  address: string | null;
  cadre_type: string | null;
  area_id: string | null;
  area_ids?: string[];
  signature_path: string | null;
};

export type PeriodTeam = {
  team_id: string;
  period_year: number;
  team_number: string;
  description: string | null;
  area_ids?: string[];
};

export type OfficialRole = "ppkbd" | "plkb";

export type PeriodOfficial = {
  official_id: string;
  period_year: number;
  role: OfficialRole;
  name: string;
  position: string;
  nip: string | null;
  signature_path: string | null;
};

export const PERIOD_MIGRATION = "supabase/migrations/202612280009_period_management.sql";
export const STRUCTURE_MIGRATION = "supabase/migrations/202612280012_period_structure.sql";

export function areaLabel(rt: string | null | undefined, lk: string | null | undefined) {
  return [rt ? `RT ${rt}` : "", lk ? `LK ${lk}` : ""].filter(Boolean).join(" / ");
}

export function compareAreas(a: Pick<Area, "rt_number" | "environment">, b: Pick<Area, "rt_number" | "environment">) {
  return (
    a.environment.localeCompare(b.environment, "id", { numeric: true }) ||
    a.rt_number.localeCompare(b.rt_number, "id", { numeric: true })
  );
}

export function parseYear(value: unknown): number | null {
  const text = Array.isArray(value) ? value[0] : value;
  if (typeof text !== "string" || !/^\d{4}$/.test(text.trim())) return null;
  return Number(text.trim());
}

export function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}
