"use server";

import { revalidatePath } from "next/cache";
import { MONTHS, UUID_PATTERN } from "@/lib/modules/definitions";
import { publicClientKey } from "@/lib/public/client-key";
import { getPublicRecord, identityValue } from "@/lib/public/data";
import { createClient } from "@/lib/supabase/server";

export type KbInputState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const KB_CODES = new Set(["I", "OW", "OP", "IP", "S", "P", "K"]);
const REASONS = new Set(["HAMIL", "IAS", "IAT", "TIA"]);
const MONTH_COLUMNS = new Set(MONTHS.map((month) => month.column));

export async function saveKbInput(
  recordId: string,
  _previous: KbInputState,
  formData: FormData,
): Promise<KbInputState> {
  if (!UUID_PATTERN.test(recordId)) return { status: "error", message: "Identitas data tidak valid." };

  if (String(formData.get("website") ?? "").trim() !== "") {
    return { status: "error", message: "Pengiriman tidak dapat diproses." };
  }

  const status = String(formData.get("statusKB") ?? "");
  const month = String(formData.get("bulan") ?? "");
  const method = String(formData.get("jenisKB") ?? "");
  const reason = String(formData.get("alasanTidakKB") ?? "");

  if (status !== "KB" && status !== "TIDAK KB") {
    return { status: "error", message: "Silakan pilih status KB terlebih dahulu." };
  }

  const payload: Record<string, unknown> = {};
  if (status === "KB") {
    if (!MONTH_COLUMNS.has(month)) return { status: "error", message: "Silakan pilih bulan." };
    if (!KB_CODES.has(method)) return { status: "error", message: "Silakan pilih jenis KB." };
    payload[month] = method;
  } else {
    if (!REASONS.has(reason)) return { status: "error", message: "Silakan pilih alasan tidak KB." };
    payload.reason_not_kb = reason;
  }

  const existing = await getPublicRecord("kb", recordId);
  if (!existing.ok) return { status: "error", message: existing.message };

  payload.family_id = existing.row.family_id;
  payload.report_year = existing.row.report_year;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_save_record", {
    p_module: "kb",
    p_id: recordId,
    p_payload: payload,
    p_expected_updated_at: String(formData.get("expected_updated_at") ?? "") || String(existing.row.updated_at ?? ""),
    p_confirmation: identityValue("kb", existing.row),
    p_confirmed: true,
    p_client_key: await publicClientKey(),
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "PGRST202"
          ? "Fitur akses publik belum tersedia di database. Migration akses publik belum diterapkan."
          : "Data tidak dapat disimpan. Silakan coba lagi.",
    };
  }

  const result = data as { ok: boolean; message?: string };
  if (!result?.ok) return { status: "error", message: result?.message ?? "Data tidak dapat disimpan." };

  revalidatePath("/data", "layout");
  revalidatePath("/laporan");
  revalidatePath("/admin", "layout");
  return { status: "success", message: "Data berhasil disimpan." };
}
