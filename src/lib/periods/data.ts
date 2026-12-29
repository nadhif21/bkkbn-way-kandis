import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/modules/references";
import {
  areaLabel,
  assignedAreaIds,
  parseStructure,
  summarizeAreas,
  teamLabel,
  type PeriodStructure,
  compareAreas,
  parseYear,
  type Area,
  type Period,
  type PeriodCadre,
  type PeriodOfficial,
  type PeriodTeam,
} from "./shared";

export type PeriodList = { periods: Period[]; activeYear: number };

export async function loadPeriods(supabase: SupabaseClient): Promise<PeriodList | null> {
  const { data, error } = await supabase
    .from("periods")
    .select("*")
    .order("year", { ascending: false });
  if (error || !data || data.length === 0) return null;
  const periods = (data as Period[]).map((period) => ({
    year: Number(period.year),
    is_active: period.is_active,
    source_year: period.source_year ?? null,
    ...(period.structure ? { structure: parseStructure(period.structure) } : {}),
  }));
  const active = periods.find((period) => period.is_active) ?? periods[0];
  return { periods, activeYear: active.year };
}

export function resolvePeriod(list: PeriodList, requested: unknown) {
  const year = parseYear(requested);
  return list.periods.find((period) => period.year === year) ?? list.periods.find((period) => period.year === list.activeYear)!;
}

export type PeriodContext = {
  year: number;
  structure: PeriodStructure;
  areas: Area[];
  areaById: Map<string, Area>;
  cadres: PeriodCadre[];
  cadreById: Map<string, PeriodCadre>;
  cadreByArea: Map<string, PeriodCadre>;
  teams: PeriodTeam[];
  teamById: Map<string, PeriodTeam>;
  officials: PeriodOfficial[];
};

export async function loadAreas(supabase: SupabaseClient): Promise<Area[]> {
  const { data } = await supabase.from("areas").select("id, rt_number, environment");
  return ((data ?? []) as Area[]).sort(compareAreas);
}

export async function loadPeriodContext(supabase: SupabaseClient, year: number): Promise<PeriodContext> {
  const [areas, cadresResult, teamsResult, officialsResult, periodResult] = await Promise.all([
    loadAreas(supabase),
    supabase.from("period_cadres").select("*").eq("period_year", year),
    supabase.from("period_teams").select("*").eq("period_year", year),
    supabase.from("period_officials").select("*").eq("period_year", year),
    supabase.from("periods").select("*").eq("year", year).maybeSingle(),
  ]);
  const failure = cadresResult.error ?? teamsResult.error ?? officialsResult.error;
  if (failure) throw failure;
  const cadres = ((cadresResult.data ?? []) as PeriodCadre[]).sort((a, b) => a.name.localeCompare(b.name, "id"));
  const teams = ((teamsResult.data ?? []) as PeriodTeam[]).sort((a, b) =>
    a.team_number.localeCompare(b.team_number, "id", { numeric: true }),
  );
  return {
    year,
    structure: parseStructure(periodResult.data?.structure),
    areas,
    areaById: new Map(areas.map((area) => [area.id, area])),
    cadres,
    cadreById: new Map(cadres.map((cadre) => [cadre.cadre_id, cadre])),
    cadreByArea: new Map(cadres.flatMap((cadre) => assignedAreaIds(cadre).map((id) => [id, cadre] as const))),
    teams,
    teamById: new Map(teams.map((team) => [team.team_id, team])),
    officials: (officialsResult.data ?? []) as PeriodOfficial[],
  };
}

export async function loadFamilyAreas(supabase: SupabaseClient, year: number) {
  const { rows, error } = await fetchAllRows<{ family_id: string; area_id: string | null }>((from, to) =>
    supabase
      .from("period_families")
      .select("family_id, area_id")
      .eq("period_year", year)
      .order("family_id")
      .range(from, to),
  );
  if (error) throw error;
  return new Map(rows.map((row) => [row.family_id, row.area_id]));
}

export function cadreInfo(context: PeriodContext, cadreId: unknown) {
  if (!cadreId) return null;
  const cadre = context.cadreById.get(String(cadreId));
  if (!cadre) return null;
  const area = summarizeAreas(assignedAreaIds(cadre), context.areaById);
  return {
    name: cadre.name,
    rt_number: area.rt_number,
    environment: area.environment,
  };
}

export function familyPlacement(context: PeriodContext, areaId: string | null | undefined) {
  const area = areaId ? context.areaById.get(areaId) : undefined;
  const cadre = areaId ? context.cadreByArea.get(areaId) : undefined;
  return {
    area_id: area?.id ?? null,
    area_label: area ? areaLabel(area.rt_number, area.environment) : "",
    rt_number: area?.rt_number ?? "",
    environment: area?.environment ?? "",
    cadre_id: cadre?.cadre_id ?? null,
    cadre: cadre ? cadreInfo(context, cadre.cadre_id) : null,
  };
}

export function cadreOptions(context: PeriodContext) {
  return context.cadres.map((cadre) => ({ value: cadre.cadre_id, label: cadre.name }));
}

export function teamOptions(context: PeriodContext) {
  return context.teams.map((team) => {
    const label = teamLabel(context.structure, team.team_number);
    const area = summarizeAreas(team.area_ids ?? [], context.areaById).label;
    return { value: team.team_id, label: area ? `${label} · ${area}` : label };
  });
}

export function areaOptions(context: PeriodContext) {
  return context.areas.map((area) => ({
    value: area.id,
    label: areaLabel(area.rt_number, area.environment),
    cadre: context.cadreByArea.get(area.id)?.name ?? null,
  }));
}
