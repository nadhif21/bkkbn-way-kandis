import { createClient } from "@/lib/supabase/server";
import type { FieldOption, ReferenceName } from "@/lib/modules/types";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { publicClientKey } from "./client-key";
import type { PublicModuleKey } from "./modules";

type Row = Record<string, unknown>;

type RpcResult = {
  ok: boolean;
  message?: string;
};

function unavailableMessage(error: { code?: string; message?: string } | null) {
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return "Fitur akses publik belum tersedia di database. Migration akses publik belum diterapkan.";
  }
  return "Data tidak dapat dimuat saat ini. Silakan coba lagi beberapa saat lagi.";
}

export type PublicListResult =
  | { ok: true; rows: Row[]; total: number; page: number; pageSize: number; periodYear: number | null }
  | { ok: false; message: string };

export async function listPublicRecords(
  module: PublicModuleKey,
  options: {
    search?: string;
    cadreId?: string | null;
    year?: number | null;
    parentId?: string | null;
    page?: number;
    pageSize?: number;
  },
): Promise<PublicListResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_list_records", {
    p_module: module,
    p_search: options.search || null,
    p_cadre_id: options.cadreId && UUID_PATTERN.test(options.cadreId) ? options.cadreId : null,
    p_year: options.year ?? null,
    p_parent_id: options.parentId && UUID_PATTERN.test(options.parentId) ? options.parentId : null,
    p_page: options.page ?? 1,
    p_page_size: options.pageSize ?? 25,
    p_client_key: await publicClientKey(),
  });
  if (error) return { ok: false, message: unavailableMessage(error) };
  const result = data as RpcResult & { rows?: Row[]; total?: number; page?: number; page_size?: number; period_year?: number };
  if (!result?.ok) return { ok: false, message: result?.message ?? "Data tidak dapat dimuat." };
  return {
    ok: true,
    rows: result.rows ?? [],
    total: Number(result.total ?? 0),
    page: Number(result.page ?? 1),
    pageSize: Number(result.page_size ?? 25),
    periodYear: result.period_year ? Number(result.period_year) : null,
  };
}

export async function getPublicRecord(
  module: PublicModuleKey,
  id: string,
): Promise<{ ok: true; row: Row } | { ok: false; message: string; notFound?: boolean }> {
  if (!UUID_PATTERN.test(id)) return { ok: false, message: "Data tidak ditemukan.", notFound: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_record", {
    p_module: module,
    p_id: id,
    p_client_key: await publicClientKey(),
  });
  if (error) return { ok: false, message: unavailableMessage(error) };
  const result = data as RpcResult & { row?: Row };
  if (!result?.ok || !result.row) {
    return {
      ok: false,
      message: result?.message ?? "Data tidak ditemukan.",
      notFound: result?.message === "Data tidak ditemukan.",
    };
  }
  return { ok: true, row: result.row };
}

export async function loadPublicReferences(): Promise<{
  ok: boolean;
  message?: string;
  periodYear?: number | null;
  options: Record<ReferenceName, FieldOption[]>;
}> {
  const empty: Record<ReferenceName, FieldOption[]> = {
    cadres: [],
    tpk_teams: [],
    sub_family_records: [],
    areas: [],
  };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_reference_options", {
    p_client_key: await publicClientKey(),
  });
  if (error) return { ok: false, message: unavailableMessage(error), options: empty };
  const result = data as RpcResult & Partial<Record<ReferenceName, FieldOption[]>> & { period_year?: number };
  if (!result?.ok) return { ok: false, message: result?.message, options: empty };
  return {
    ok: true,
    periodYear: result.period_year ? Number(result.period_year) : null,
    options: {
      cadres: result.cadres ?? [],
      tpk_teams: result.tpk_teams ?? [],
      sub_family_records: result.sub_family_records ?? [],
      areas: result.areas ?? [],
    },
  };
}

export function identityValue(module: PublicModuleKey, row: Row) {
  const one = (value: unknown) => (Array.isArray(value) ? value[0] : value) as Row | null | undefined;
  switch (module) {
    case "tpk": {
      const target = String(row.target ?? "").trim();
      if (target) return target;
      return `Tim ${String(one(row.team)?.team_number ?? "")}`;
    }
    case "acceptors":
      return String(row.acceptor_name ?? "");
    case "families":
      return String(row.wife_name ?? "");
    case "kb":
      return String(one(row.family)?.wife_name ?? "");
  }
}
