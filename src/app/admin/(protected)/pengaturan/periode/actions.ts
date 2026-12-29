"use server";

import { revalidatePath } from "next/cache";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import type { CadreDraft, OfficialDraft, PeriodDraft, TeamDraft } from "@/lib/periods/personnel";
import { loadPeriods } from "@/lib/periods/data";
import { isNewStructure, normalizeName, parseStructure, STRUCTURE_MIGRATION } from "@/lib/periods/shared";
import { describeDatabaseError } from "@/lib/supabase/errors";

export type PeriodActionResult = { ok: boolean; message: string };
export type PersonnelKind = "cadre" | "team" | "ppkbd" | "plkb";

const KINDS = new Set<PersonnelKind>(["cadre", "team", "ppkbd", "plkb"]);

function validYear(year: number) {
  return Number.isInteger(year) && year >= 1900 && year <= 2200;
}

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function id(value: unknown) {
  return typeof value === "string" && UUID_PATTERN.test(value) ? value : undefined;
}

function cadreItem(item: CadreDraft) {
  return {
    cadre_id: id(item.cadre_id),
    name: clean(item.name, 150),
    phone: clean(item.phone, 30),
    address: clean(item.address, 500),
    cadre_type: clean(item.cadre_type, 100),
    rt: clean(item.rt, 100),
    lk: clean(item.lk, 150),
  };
}

function teamItem(item: TeamDraft) {
  return {
    team_id: id(item.team_id),
    team_number: clean(item.team_number, 150),
    description: clean(item.description, 500),
    rt: clean(item.rt, 100),
    lk: clean(item.lk, 150),
  };
}

function officialItem(item: OfficialDraft) {
  return {
    official_id: id(item.official_id),
    name: clean(item.name, 150),
    position: clean(item.position, 150),
    nip: clean(item.nip, 40),
  };
}

function refresh() {
  revalidatePath("/", "layout");
}

function hasDuplicate(values: string[]) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return null;
}

export async function createPeriod(year: number, sourceYear: number, draft: PeriodDraft): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year) || !validYear(sourceYear)) return { ok: false, message: "Tahun periode tidak valid." };

  const structure = parseStructure(draft.structure);
  const periods = await loadPeriods(auth.supabase);
  const supported = Boolean(periods?.periods.some((period) => period.structure));
  if (!supported && isNewStructure(structure)) {
    return { ok: false, message: `Struktur baru belum tersedia. Jalankan migration ${STRUCTURE_MIGRATION} di Supabase.` };
  }
  const cadres = (draft.cadres ?? []).slice(0, 500).map(cadreItem);
  const teams = (draft.teams ?? []).slice(0, 200).map(teamItem);
  const duplicateCadre = hasDuplicate(cadres.map((item) => normalizeName(item.name))) ?? hasDuplicate(cadres.flatMap((item) => (item.cadre_id ? [item.cadre_id] : [])));
  if (duplicateCadre) return { ok: false, message: "Ada kader yang tercantum lebih dari satu kali." };
  const duplicateTeam = hasDuplicate(teams.map((item) => normalizeName(isNewStructure(structure) ? item.team_number : item.team_number.replace(/^tim\s+/i, ""))));
  if (duplicateTeam) return { ok: false, message: `${isNewStructure(structure) ? "Pendamping KRS" : "Tim"} ${duplicateTeam} tercantum lebih dari satu kali.` };

  const { error } = await auth.supabase.rpc("admin_create_period", {
    p_year: year,
    p_source_year: sourceYear,
    p_payload: {
      structure,
      cadres,
      teams,
      ppkbd: draft.ppkbd ? officialItem(draft.ppkbd) : null,
      plkb: draft.plkb ? officialItem(draft.plkb) : null,
    },
  });
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: `Periode ${year} berhasil dibuat.` };
}

export async function activatePeriod(year: number): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year)) return { ok: false, message: "Tahun periode tidak valid." };
  const { error } = await auth.supabase.rpc("admin_activate_period", { p_year: year });
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: `Periode ${year} sekarang aktif.` };
}

export async function deletePeriod(year: number): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year)) return { ok: false, message: "Tahun periode tidak valid." };
  const { error } = await auth.supabase.rpc("admin_delete_period", { p_year: year });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return { ok: false, message: "Fitur hapus periode belum tersedia. Jalankan migration supabase/migrations/202612280010_remove_period_lock_and_delete_period.sql di Supabase." };
  }
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: `Periode ${year} berhasil dihapus.` };
}

export async function savePersonnel(
  year: number,
  kind: PersonnelKind,
  item: CadreDraft | TeamDraft | OfficialDraft,
): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year) || !KINDS.has(kind)) return { ok: false, message: "Permintaan tidak valid." };
  const payload =
    kind === "cadre" ? cadreItem(item as CadreDraft) : kind === "team" ? teamItem(item as TeamDraft) : officialItem(item as OfficialDraft);
  if ("rt" in payload && /[/,;]/.test(payload.rt)) {
    const periods = await loadPeriods(auth.supabase);
    if (!periods?.periods.some((period) => period.structure)) {
      return { ok: false, message: `Penugasan beberapa RT belum tersedia. Jalankan migration ${STRUCTURE_MIGRATION} di Supabase.` };
    }
  }
  const { error } = await auth.supabase.rpc("admin_save_period_personnel", { p_year: year, p_kind: kind, p_item: payload });
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: "Data berhasil disimpan." };
}

export async function removePersonnel(year: number, kind: PersonnelKind, personnelId: string): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year) || !KINDS.has(kind) || !UUID_PATTERN.test(personnelId)) return { ok: false, message: "Permintaan tidak valid." };
  const { error } = await auth.supabase.rpc("admin_remove_period_personnel", { p_year: year, p_kind: kind, p_id: personnelId });
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: `Dikeluarkan dari periode ${year}.` };
}

export async function addArea(rt: string, lk: string): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  const { error } = await auth.supabase.rpc("admin_add_area", { p_rt: clean(rt, 20), p_lk: clean(lk, 150) });
  if (error) return { ok: false, message: describeDatabaseError(error) };
  refresh();
  return { ok: true, message: "Wilayah RT/LK tersimpan." };
}

export async function saveSignature(year: number, kind: PersonnelKind, personnelId: string, formData: FormData | null): Promise<PeriodActionResult> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (!validYear(year) || !KINDS.has(kind) || kind === "team" || !UUID_PATTERN.test(personnelId)) {
    return { ok: false, message: "Permintaan tidak valid." };
  }

  let path = "";
  if (formData) {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Pilih berkas gambar tanda tangan." };
    if (file.size > 2 * 1024 * 1024) return { ok: false, message: "Ukuran berkas maksimal 2 MB." };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!png && !jpg) return { ok: false, message: "Berkas harus berupa gambar PNG atau JPEG." };
    path = `periode-${year}-${kind}-${crypto.randomUUID()}.${png ? "png" : "jpg"}`;
    const { error } = await auth.supabase.storage
      .from("signatures")
      .upload(path, bytes, { contentType: png ? "image/png" : "image/jpeg", upsert: false });
    if (error) return { ok: false, message: "Gambar tanda tangan tidak dapat diunggah." };
  }

  const { error } = await auth.supabase.rpc("admin_set_period_signature", {
    p_year: year,
    p_kind: kind,
    p_id: personnelId,
    p_path: path,
  });
  if (error) {
    if (path) await auth.supabase.storage.from("signatures").remove([path]);
    return { ok: false, message: describeDatabaseError(error) };
  }
  refresh();
  return { ok: true, message: path ? "Tanda tangan berhasil disimpan." : "Tanda tangan dihapus dari periode ini." };
}
