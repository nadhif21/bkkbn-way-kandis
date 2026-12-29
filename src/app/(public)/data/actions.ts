"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { validateModuleForm } from "@/lib/modules/validation";
import { publicClientKey } from "@/lib/public/client-key";
import { getPublicRecord, loadActivePeriod } from "@/lib/public/data";
import { getPublicModule, publicFields, publicListPath } from "@/lib/public/modules";
import { createClient } from "@/lib/supabase/server";
import { applyMonthDates, periodModule } from "@/lib/periods/modules";
import { parseYear } from "@/lib/periods/shared";

export type PublicFormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
};

function submittedValues(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }
  return values;
}

export async function savePublicRecord(
  moduleKey: string,
  recordId: string | null,
  _previous: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  const publicModule = getPublicModule(moduleKey);
  const values = submittedValues(formData);
  if (!publicModule) return { status: "error", message: "Modul tidak dikenal.", values };

  if (recordId !== null && !UUID_PATTERN.test(recordId)) {
    return { status: "error", message: "Identitas data tidak valid.", values };
  }

  // Kolom tersembunyi untuk menyaring pengiriman otomatis.
  if (String(formData.get("website") ?? "").trim() !== "") {
    return { status: "error", message: "Pengiriman tidak dapat diproses.", values };
  }

  const periodYear = parseYear(formData.get("period_year"));
  const structure = periodYear ? (await loadActivePeriod())?.structure : undefined;
  const definition = periodYear ? periodModule(publicModule.definition, structure) : publicModule.definition;
  const editable = new Set(publicFields(definition, recordId !== null).map((field) => field.name));
  const validationData = new FormData();
  for (const field of definition.fields) {
    if (editable.has(field.name)) {
      const value = formData.get(field.name);
      if (typeof value === "string") validationData.set(field.name, value);
    }
  }

  let expectedUpdatedAt: string | null = null;
  if (recordId) {
    const existing = await getPublicRecord(publicModule.key, recordId);
    if (!existing.ok) return { status: "error", message: existing.message, values };
    expectedUpdatedAt = String(formData.get("expected_updated_at") ?? "") || null;
    for (const field of definition.fields) {
      if (!editable.has(field.name)) {
        const current = existing.row[field.name];
        if (current !== null && current !== undefined) validationData.set(field.name, String(current));
      }
    }
  }

  const validation = validateModuleForm(
    { ...definition, fields: definition.fields.filter((field) => editable.has(field.name) || recordId !== null) },
    validationData,
  );
  applyMonthDates(definition.fields, validation.values, validation.errors, periodYear);
  const reportingDate = validation.values.reporting_date;
  if (periodYear && typeof reportingDate === "string" && !validation.errors.reporting_date && Number(reportingDate.slice(0, 4)) !== periodYear) {
    validation.errors.reporting_date = definition.fields.some((field) => field.name === "reporting_date" && field.type === "month")
      ? `Bulan harus berada pada periode ${periodYear}.`
      : `Tanggal pelaporan harus berada pada periode ${periodYear}.`;
  }
  if (Object.keys(validation.errors).length > 0) {
    return {
      status: "error",
      message: "Periksa kembali isian yang ditandai.",
      errors: validation.errors,
      values,
    };
  }

  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(validation.values)) {
    if (editable.has(key)) payload[key] = value;
  }

  const confirmed = formData.get("confirmed") === "on";
  const confirmation = String(formData.get("confirmation") ?? "").slice(0, 200);

  if (recordId && !confirmed) {
    return {
      status: "error",
      message: "Centang pernyataan konfirmasi sebelum menyimpan perubahan.",
      errors: { confirmed: "Pernyataan konfirmasi wajib dicentang." },
      values,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_save_record", {
    p_module: publicModule.key,
    p_id: recordId,
    p_payload: payload,
    p_expected_updated_at: expectedUpdatedAt,
    p_confirmation: recordId ? confirmation : null,
    p_confirmed: recordId ? confirmed : false,
    p_client_key: await publicClientKey(),
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "PGRST202"
          ? "Fitur akses publik belum tersedia di database. Migration akses publik belum diterapkan."
          : "Data tidak dapat disimpan. Silakan coba lagi.",
      values,
    };
  }

  const result = data as { ok: boolean; message?: string };
  if (!result?.ok) {
    return { status: "error", message: result?.message ?? "Data tidak dapat disimpan.", values };
  }

  revalidatePath("/data", "layout");
  revalidatePath("/laporan");
  redirect(`${publicListPath(publicModule.key)}?pesan=${recordId ? "diubah" : "ditambahkan"}`);
}
