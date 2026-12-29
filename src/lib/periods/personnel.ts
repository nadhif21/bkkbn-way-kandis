import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/modules/references";
import { loadAreas, loadPeriods } from "./data";
import { assignedAreaIds, parseStructure, summarizeAreas, type OfficialRole, type PeriodCadre, type PeriodOfficial, type PeriodStructure, type PeriodTeam } from "./shared";

export type CadreDraft = {
  cadre_id?: string;
  name: string;
  phone: string;
  address: string;
  cadre_type: string;
  rt: string;
  lk: string;
};

export type TeamDraft = {
  team_id?: string;
  team_number: string;
  description: string;
  rt: string;
  lk: string;
};

export type OfficialDraft = {
  official_id?: string;
  name: string;
  position: string;
  nip: string;
};

export type PeriodDraft = {
  structure?: PeriodStructure;
  cadres: CadreDraft[];
  teams: TeamDraft[];
  ppkbd: OfficialDraft | null;
  plkb: OfficialDraft | null;
};

export type PersonnelCatalog = {
  byYear: Record<number, PeriodDraft>;
  structures: Record<number, PeriodStructure>;
  structureSupported: boolean;
  cadres: (CadreDraft & { cadre_id: string; lastYear: number | null })[];
  teams: (TeamDraft & { team_id: string; lastYear: number | null; structure: PeriodStructure })[];
  officials: (OfficialDraft & { official_id: string; role: OfficialRole | null; lastYear: number | null })[];
};

export async function loadPersonnelCatalog(supabase: SupabaseClient): Promise<PersonnelCatalog> {
  const [periodList, areas, periodCadres, periodTeams, periodOfficials, cadres, teams, officials] = await Promise.all([
    loadPeriods(supabase),
    loadAreas(supabase),
    fetchAllRows<PeriodCadre>((from, to) => supabase.from("period_cadres").select("*").order("period_year", { ascending: false }).order("id").range(from, to)),
    fetchAllRows<PeriodTeam>((from, to) => supabase.from("period_teams").select("*").order("period_year", { ascending: false }).order("id").range(from, to)),
    fetchAllRows<PeriodOfficial>((from, to) => supabase.from("period_officials").select("*").order("period_year", { ascending: false }).order("id").range(from, to)),
    fetchAllRows<{ id: string; name: string; phone: string | null; address: string | null; cadre_type: string | null; rt_number: string | null; environment: string | null }>(
      (from, to) => supabase.from("cadres").select("id, name, phone, address, cadre_type, rt_number, environment").order("name").order("id").range(from, to),
    ),
    fetchAllRows<{ id: string; team_number: string; description: string | null }>(
      (from, to) => supabase.from("tpk_teams").select("id, team_number, description").order("team_number").order("id").range(from, to),
    ),
    fetchAllRows<{ id: string; name: string }>((from, to) => supabase.from("officials").select("id, name").order("name").order("id").range(from, to)),
  ]);
  const failure = periodCadres.error ?? periodTeams.error ?? periodOfficials.error ?? cadres.error ?? teams.error ?? officials.error;
  if (failure) throw failure;

  const areaById = new Map(areas.map((area) => [area.id, area]));
  const structures: Record<number, PeriodStructure> = {};
  for (const period of periodList?.periods ?? []) structures[period.year] = parseStructure(period.structure);
  const structureSupported = Boolean(periodList?.periods.some((period) => period.structure));
  const byYear: Record<number, PeriodDraft> = {};
  const draftFor = (year: number) => (byYear[year] ??= { cadres: [], teams: [], ppkbd: null, plkb: null });

  const cadreDraft = (row: PeriodCadre): CadreDraft & { cadre_id: string } => {
    const area = summarizeAreas(assignedAreaIds(row), areaById);
    return {
      cadre_id: row.cadre_id,
      name: row.name,
      phone: row.phone ?? "",
      address: row.address ?? "",
      cadre_type: row.cadre_type ?? "",
      rt: area.rt_number,
      lk: area.environment,
    };
  };
  const teamDraft = (row: PeriodTeam): TeamDraft & { team_id: string } => {
    const area = summarizeAreas(row.area_ids ?? [], areaById);
    return {
      team_id: row.team_id,
      team_number: row.team_number,
      description: row.description ?? "",
      rt: area.rt_number,
      lk: area.environment,
    };
  };
  const officialDraft = (row: PeriodOfficial): OfficialDraft & { official_id: string } => ({
    official_id: row.official_id,
    name: row.name,
    position: row.position,
    nip: row.nip ?? "",
  });

  const latestCadre = new Map<string, PeriodCadre>();
  for (const row of periodCadres.rows) {
    draftFor(row.period_year).cadres.push(cadreDraft(row));
    if (!latestCadre.has(row.cadre_id)) latestCadre.set(row.cadre_id, row);
  }
  const latestTeam = new Map<string, PeriodTeam>();
  for (const row of periodTeams.rows) {
    draftFor(row.period_year).teams.push(teamDraft(row));
    if (!latestTeam.has(row.team_id)) latestTeam.set(row.team_id, row);
  }
  const latestOfficial = new Map<string, PeriodOfficial>();
  for (const row of periodOfficials.rows) {
    draftFor(row.period_year)[row.role] = officialDraft(row);
    if (!latestOfficial.has(row.official_id)) latestOfficial.set(row.official_id, row);
  }
  for (const draft of Object.values(byYear)) {
    draft.cadres.sort((a, b) => a.name.localeCompare(b.name, "id"));
    draft.teams.sort((a, b) => a.team_number.localeCompare(b.team_number, "id", { numeric: true }));
  }

  return {
    byYear,
    structures,
    structureSupported,
    cadres: cadres.rows
      .map((row) => {
        const latest = latestCadre.get(row.id);
        if (latest) return { ...cadreDraft(latest), lastYear: latest.period_year };
        return {
          cadre_id: row.id,
          name: row.name,
          phone: row.phone ?? "",
          address: row.address ?? "",
          cadre_type: row.cadre_type ?? "",
          rt: row.rt_number ?? "",
          lk: row.environment ?? "",
          lastYear: null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "id")),
    teams: teams.rows
      .map((row) => {
        const latest = latestTeam.get(row.id);
        if (latest) return { ...teamDraft(latest), lastYear: latest.period_year, structure: parseStructure(structures[latest.period_year]) };
        return {
          team_id: row.id,
          team_number: row.team_number,
          description: row.description ?? "",
          rt: "",
          lk: "",
          lastYear: null,
          structure: parseStructure(/^(tim\s*)?\d+$/i.test(row.team_number.trim()) ? "legacy" : "pendamping"),
        };
      })
      .sort((a, b) => a.team_number.localeCompare(b.team_number, "id", { numeric: true })),
    officials: officials.rows
      .map((row) => {
        const latest = latestOfficial.get(row.id);
        if (latest) return { ...officialDraft(latest), role: latest.role, lastYear: latest.period_year };
        return { official_id: row.id, name: row.name, position: "", nip: "", role: null, lastYear: null };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "id")),
  };
}

export async function signatureUrls(supabase: SupabaseClient, paths: (string | null)[]) {
  const urls: Record<string, string> = {};
  const stored: string[] = [];
  for (const path of new Set(paths.filter((item): item is string => Boolean(item)))) {
    if (path.startsWith("public:")) urls[path] = `/${path.slice("public:".length)}`;
    else stored.push(path);
  }
  if (stored.length > 0) {
    const { data } = await supabase.storage.from("signatures").createSignedUrls(stored, 600);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
    }
  }
  return urls;
}
