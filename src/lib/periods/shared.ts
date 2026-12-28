export type Period = {
  year: number;
  is_active: boolean;
  source_year: number | null;
};

export type Area = { id: string; rt_number: string; environment: string };

export type PeriodCadre = {
  cadre_id: string;
  period_year: number;
  name: string;
  phone: string | null;
  address: string | null;
  cadre_type: string | null;
  area_id: string | null;
  signature_path: string | null;
};

export type PeriodTeam = {
  team_id: string;
  period_year: number;
  team_number: string;
  description: string | null;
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
