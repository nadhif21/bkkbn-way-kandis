import type { SupabaseClient } from "@supabase/supabase-js";
import type { FieldOption, ReferenceName } from "./types";

const PAGE_SIZE = 1000;

export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
): Promise<{ rows: T[]; error: { message: string; code?: string } | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) return { rows, error };
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return { rows, error: null };
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export async function loadReferenceOptions(
  supabase: SupabaseClient,
  reference: ReferenceName,
  includeIds: string[] = [],
): Promise<FieldOption[]> {
  if (reference === "cadres") {
    const { rows } = await fetchAllRows<{ id: string; name: string; deleted_at: string | null; is_active: boolean }>(
      (from, to) =>
        supabase
          .from("cadres")
          .select("id, name, deleted_at, is_active")
          .order("name")
          .range(from, to),
    );
    return rows
      .filter((row) => (!row.deleted_at && row.is_active) || includeIds.includes(row.id))
      .map((row) => ({
        value: row.id,
        label: row.deleted_at || !row.is_active ? `${row.name} (tidak aktif)` : row.name,
      }));
  }

  if (reference === "tpk_teams") {
    const { rows } = await fetchAllRows<{ id: string; team_number: string; is_active: boolean }>((from, to) =>
      supabase.from("tpk_teams").select("id, team_number, is_active").order("team_number").range(from, to),
    );
    return rows
      .filter((row) => row.is_active || includeIds.includes(row.id))
      .map((row) => ({
        value: row.id,
        label: row.is_active ? `Tim ${row.team_number}` : `Tim ${row.team_number} (tidak aktif)`,
      }));
  }

  if (reference === "sub_family_records") {
    const { rows } = await fetchAllRows<{
      id: string;
      husband_name: string;
      wife_name: string;
      rt_number: string | null;
      cadre: { name: string } | { name: string }[] | null;
    }>((from, to) =>
      supabase
        .from("sub_family_records")
        .select("id, husband_name, wife_name, rt_number, cadre:cadres(name)")
        .order("wife_name")
        .order("id")
        .range(from, to),
    );
    return rows.map((row) => {
      const cadre = one(row.cadre)?.name;
      const parts = [`${row.husband_name} / ${row.wife_name}`];
      if (row.rt_number) parts.push(`RT ${row.rt_number}`);
      if (cadre) parts.push(`Kader ${cadre}`);
      return { value: row.id, label: parts.join(" · ") };
    });
  }

  return [];
}

export function relationLabel(record: Record<string, unknown>, field: string): string {
  const relation = (key: string) => one(record[key] as Record<string, unknown> | Record<string, unknown>[] | null);

  if (field === "cadre_id") return String(relation("cadre")?.name ?? "");
  if (field === "area_id") {
    const area = String(relation("area")?.label ?? record.area_label ?? "");
    const cadre = String(relation("cadre")?.name ?? record.cadre_name ?? "");
    if (!area) return "";
    return `${area} · ${cadre || "Belum ada kader"}`;
  }
  if (field === "recorded_by") return String(relation("recorder")?.name ?? "");
  if (field === "team_id") {
    const team = relation("team");
    if (!team) return "";
    return team.label ? String(team.label) : `Tim ${team.team_number}`;
  }
  if (field === "family_id") {
    const family = relation("family");
    if (!family) return "";
    const cadre = one(family.cadre as { name: string } | { name: string }[] | null)?.name;
    const area = family.area_label ? ` · ${family.area_label}` : "";
    return `${family.husband_name} / ${family.wife_name}${area}${cadre ? ` · ${cadre}` : ""}`;
  }
  return "";
}
