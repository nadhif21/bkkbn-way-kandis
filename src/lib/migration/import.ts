import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/modules/references";
import { DB_MONTH_COLUMNS, keyOf } from "./legacy";
import type { MigrationPlan } from "./plan";

export type ImportResult = {
  table: string;
  planned: number;
  inserted: number;
  existing: number;
  failed: number;
  totalAfter: number | null;
  error?: string;
};

type Row = Record<string, unknown>;

async function insertBatches(
  supabase: SupabaseClient,
  table: string,
  rows: Row[],
): Promise<{ inserted: number; failed: number; error?: string }> {
  let inserted = 0;
  let failed = 0;
  let error: string | undefined;
  const size = 200;
  for (let index = 0; index < rows.length; index += size) {
    const batch = rows.slice(index, index + size);
    const { error: batchError } = await supabase.from(table).insert(batch);
    if (!batchError) {
      inserted += batch.length;
      continue;
    }
    for (const row of batch) {
      const { error: rowError } = await supabase.from(table).insert(row);
      if (rowError) {
        failed += 1;
        error ??= rowError.message;
      } else {
        inserted += 1;
      }
    }
  }
  return { inserted, failed, error };
}

async function countRows(supabase: SupabaseClient, table: string) {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
  return error ? null : count;
}

async function loadAll<T extends Row>(supabase: SupabaseClient, table: string, columns: string) {
  const result = await fetchAllRows<T>((from, to) =>
    supabase.from(table).select(columns).order("id").range(from, to) as unknown as PromiseLike<{
      data: T[] | null;
      error: { message: string; code?: string } | null;
    }>,
  );
  if (result.error) throw new Error(`Tabel ${table} tidak dapat dibaca: ${result.error.message}`);
  return result.rows;
}

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function multiplicityKey(parts: unknown[]) {
  return parts.map((part) => keyOf(part)).join("|");
}

export async function importMigrationPlan(supabase: SupabaseClient, plan: MigrationPlan): Promise<ImportResult[]> {
  const results: ImportResult[] = [];

  const existingCadres = await loadAll<{ id: string; name: string }>(supabase, "cadres", "id, name");
  const cadreIds = new Map(existingCadres.map((row) => [keyOf(row.name), row.id]));
  const newCadres = plan.cadres
    .filter((cadre) => !cadreIds.has(keyOf(cadre.name)))
    .map((cadre) => ({ id: randomUUID(), name: cadre.name, cadre_type: "Sub PPKBD", is_active: true }));
  for (const cadre of newCadres) cadreIds.set(keyOf(cadre.name), cadre.id);
  const cadreInsert = await insertBatches(supabase, "cadres", newCadres);
  results.push({
    table: "cadres",
    planned: plan.cadres.length,
    inserted: cadreInsert.inserted,
    existing: plan.cadres.length - newCadres.length,
    failed: cadreInsert.failed,
    totalAfter: await countRows(supabase, "cadres"),
    error: cadreInsert.error,
  });
  if (cadreInsert.failed > 0) {
    for (const cadre of newCadres) cadreIds.delete(keyOf(cadre.name));
    for (const row of await loadAll<{ id: string; name: string }>(supabase, "cadres", "id, name")) {
      cadreIds.set(keyOf(row.name), row.id);
    }
  }

  const existingTeams = await loadAll<{ id: string; team_number: string }>(supabase, "tpk_teams", "id, team_number");
  const teamIds = new Map(existingTeams.map((row) => [keyOf(row.team_number), row.id]));
  const newTeams = plan.teams
    .filter((team) => !teamIds.has(keyOf(team.teamNumber)))
    .map((team) => ({ id: randomUUID(), team_number: team.teamNumber, description: `Tim ${team.teamNumber}`, is_active: true }));
  for (const team of newTeams) teamIds.set(keyOf(team.team_number), team.id);
  const teamInsert = await insertBatches(supabase, "tpk_teams", newTeams);
  results.push({
    table: "tpk_teams",
    planned: plan.teams.length,
    inserted: teamInsert.inserted,
    existing: plan.teams.length - newTeams.length,
    failed: teamInsert.failed,
    totalAfter: await countRows(supabase, "tpk_teams"),
    error: teamInsert.error,
  });

  const tpkKey = (row: Row, teamNumber: unknown) =>
    multiplicityKey([
      teamNumber,
      row.reporting_date,
      row.target,
      row.target_count,
      row.at_risk_count,
      row.assisted_count,
      row.intervention,
      row.frequency,
      row.funding_source,
      row.assistance_actor,
      row.data_source,
      row.notes,
    ]);
  const existingTpk = await loadAll<Row & { team: { team_number: string } | { team_number: string }[] | null }>(
    supabase,
    "tpk_assistance_records",
    "id, reporting_date, target, target_count, at_risk_count, assisted_count, intervention, frequency, funding_source, assistance_actor, data_source, notes, team:tpk_teams(team_number)",
  );
  const tpkExisting = new Map<string, number>();
  for (const row of existingTpk) {
    const team = Array.isArray(row.team) ? row.team[0] : row.team;
    const key = tpkKey(row, team?.team_number);
    tpkExisting.set(key, (tpkExisting.get(key) ?? 0) + 1);
  }
  const tpkRows: Row[] = [];
  let tpkMissingTeam = 0;
  for (const item of plan.tpk) {
    const teamId = teamIds.get(keyOf(item.teamNumber));
    if (!teamId) {
      tpkMissingTeam += 1;
      continue;
    }
    const key = tpkKey(item, item.teamNumber);
    const remaining = tpkExisting.get(key) ?? 0;
    if (remaining > 0) {
      tpkExisting.set(key, remaining - 1);
      continue;
    }
    tpkRows.push({
      team_id: teamId,
      reporting_date: item.reporting_date,
      target: item.target,
      target_count: item.target_count,
      at_risk_count: item.at_risk_count,
      assisted_count: item.assisted_count,
      intervention: item.intervention,
      frequency: item.frequency,
      funding_source: item.funding_source,
      assistance_actor: item.assistance_actor,
      data_source: item.data_source,
      notes: item.notes,
    });
  }
  const tpkInsert = await insertBatches(supabase, "tpk_assistance_records", tpkRows);
  results.push({
    table: "tpk_assistance_records",
    planned: plan.tpk.length,
    inserted: tpkInsert.inserted,
    existing: plan.tpk.length - tpkRows.length - tpkMissingTeam,
    failed: tpkInsert.failed + tpkMissingTeam,
    totalAfter: await countRows(supabase, "tpk_assistance_records"),
    error: tpkInsert.error ?? (tpkMissingTeam ? "Sebagian tim TPK tidak tersedia." : undefined),
  });

  const acceptorKey = (row: Row) =>
    multiplicityKey([row.acceptor_name, row.nik, row.husband_name, row.contraceptive_method, row.installation_date, row.phone]);
  const existingAcceptors = await loadAll<Row>(
    supabase,
    "acceptors",
    "id, acceptor_name, nik, husband_name, contraceptive_method, installation_date, phone",
  );
  const acceptorExisting = new Set(existingAcceptors.map(acceptorKey));
  const acceptorRows = plan.acceptors
    .filter((item) => !acceptorExisting.has(acceptorKey(item)))
    .map((item) => ({
      cadre_id: item.cadreName ? cadreIds.get(keyOf(item.cadreName)) ?? null : null,
      acceptor_name: item.acceptor_name,
      nik: item.nik,
      phone: item.phone,
      age: item.age,
      children_count: item.children_count,
      husband_name: item.husband_name,
      contraceptive_method: item.contraceptive_method,
      installation_location: item.installation_location,
      installation_date: item.installation_date,
    }));
  const acceptorInsert = await insertBatches(supabase, "acceptors", acceptorRows);
  results.push({
    table: "acceptors",
    planned: plan.acceptors.length,
    inserted: acceptorInsert.inserted,
    existing: plan.acceptors.length - acceptorRows.length,
    failed: acceptorInsert.failed,
    totalAfter: await countRows(supabase, "acceptors"),
    error: acceptorInsert.error,
  });

  const familyKey = (row: Row) => multiplicityKey([row.husband_name, row.wife_name, text(row.wife_birth_date).slice(0, 10)]);
  const existingFamilies = await loadAll<Row & { id: string }>(
    supabase,
    "sub_family_records",
    "id, husband_name, wife_name, wife_birth_date",
  );
  const familyIds = new Map<string, string>();
  for (const row of existingFamilies) {
    const key = familyKey(row);
    if (!familyIds.has(key)) familyIds.set(key, row.id);
  }
  const newFamilies: Row[] = [];
  const plannedFamilyIds = new Map<string, string>();
  for (const family of plan.families) {
    const key = familyKey(family);
    const existing = familyIds.get(key);
    if (existing) {
      plannedFamilyIds.set(family.key, existing);
      continue;
    }
    const id = randomUUID();
    familyIds.set(key, id);
    plannedFamilyIds.set(family.key, id);
    newFamilies.push({
      id,
      cadre_id: family.cadreName ? cadreIds.get(keyOf(family.cadreName)) ?? null : null,
      husband_name: family.husband_name,
      wife_name: family.wife_name,
      wife_birth_date: family.wife_birth_date,
      is_pus: true,
      notes: family.notes,
    });
  }
  const familyInsert = await insertBatches(supabase, "sub_family_records", newFamilies);
  results.push({
    table: "sub_family_records",
    planned: plan.families.length,
    inserted: familyInsert.inserted,
    existing: plan.families.length - newFamilies.length,
    failed: familyInsert.failed,
    totalAfter: await countRows(supabase, "sub_family_records"),
    error: familyInsert.error,
  });

  const storedFamilies = new Set(
    (await loadAll<{ id: string }>(supabase, "sub_family_records", "id")).map((row) => row.id),
  );
  const existingKb = await loadAll<{ family_id: string; report_year: number }>(
    supabase,
    "sub_kb_records",
    "id, family_id, report_year",
  );
  const kbExisting = new Set(
    existingKb.filter((row) => row.report_year === plan.reportYear).map((row) => row.family_id),
  );
  let kbMissingFamily = 0;
  let kbAlready = 0;
  const kbRows: Row[] = [];
  for (const family of plan.families) {
    const familyId = plannedFamilyIds.get(family.key);
    if (!familyId || !storedFamilies.has(familyId)) {
      kbMissingFamily += 1;
      continue;
    }
    if (kbExisting.has(familyId)) {
      kbAlready += 1;
      continue;
    }
    kbExisting.add(familyId);
    const row: Row = {
      family_id: familyId,
      report_year: plan.reportYear,
      pus_age_group: family.kb.pus_age_group,
      reason_not_kb: family.kb.reason_not_kb,
      counseling: family.kb.counseling,
      notes: family.kb.notes,
    };
    DB_MONTH_COLUMNS.forEach((column, index) => {
      row[column] = family.kb.months[index] ?? null;
    });
    kbRows.push(row);
  }
  const kbInsert = await insertBatches(supabase, "sub_kb_records", kbRows);
  results.push({
    table: "sub_kb_records",
    planned: plan.families.length,
    inserted: kbInsert.inserted,
    existing: kbAlready,
    failed: kbInsert.failed + kbMissingFamily,
    totalAfter: await countRows(supabase, "sub_kb_records"),
    error: kbInsert.error ?? (kbMissingFamily ? "Sebagian keluarga tidak tersimpan sehingga kesertaan KB tidak dibuat." : undefined),
  });

  return results;
}
