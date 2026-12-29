"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { getModule, UUID_PATTERN } from "@/lib/modules/definitions";
import { validateModuleForm } from "@/lib/modules/validation";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { loadPeriods } from "@/lib/periods/data";
import { applyMonthDates, periodModule, usesPeriod } from "@/lib/periods/modules";
import { parseYear } from "@/lib/periods/shared";

export type FormState = {
  status: "idle" | "error" | "success";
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

function safeReturnPath(value: FormDataEntryValue | null, fallback: string) {
  if (typeof value === "string" && value.startsWith("/admin/") && !value.startsWith("//")) {
    return value;
  }
  return fallback;
}

export async function saveRecord(
  moduleKey: string,
  recordId: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const definition = getModule(moduleKey);
  if (!definition) {
    return { status: "error", message: "Modul tidak dikenal." };
  }

  if (recordId !== null && !UUID_PATTERN.test(recordId)) {
    return { status: "error", message: "Identitas data tidak valid." };
  }

  const auth = await requireAdministratorForAction();
  if (!auth.ok) {
    return { status: "error", message: auth.message, values: submittedValues(formData) };
  }

  const periods = await loadPeriods(auth.supabase);
  if (periods && !usesPeriod(definition.key)) {
    return { status: "error", message: "Personel dikelola melalui Manajemen Periode." };
  }
  const periodYear = periods ? parseYear(formData.get("period_year")) ?? periods.activeYear : null;
  if (periods && !periods.periods.some((period) => period.year === periodYear)) {
    return { status: "error", message: "Periode tidak ditemukan.", values: submittedValues(formData) };
  }

  const structure = periods?.periods.find((period) => period.year === periodYear)?.structure;
  const formDefinition = periods ? periodModule(definition, structure) : definition;
  const { values, errors } = validateModuleForm(formDefinition, formData);
  applyMonthDates(formDefinition.fields, values, errors, periodYear);
  if (periodYear && definition.key === "tpk" && typeof values.reporting_date === "string" && !errors.reporting_date) {
    if (Number(values.reporting_date.slice(0, 4)) !== periodYear) {
      errors.reporting_date = formDefinition.fields.some((field) => field.name === "reporting_date" && field.type === "month")
        ? `Bulan harus berada pada periode ${periodYear}.`
        : `Tanggal pelaporan harus berada pada periode ${periodYear}.`;
    }
  }
  if (Object.keys(errors).length > 0) {
    return {
      status: "error",
      message: "Periksa kembali isian yang ditandai.",
      errors,
      values: submittedValues(formData),
    };
  }

  if (periodYear && definition.key === "acceptors") values.period_year = periodYear;
  if (periodYear && definition.key === "kb") values.report_year = periodYear;

  if (periodYear && definition.key === "families") {
    const { area_id: areaId, ...payload } = values;
    const { error } = await auth.supabase.rpc("admin_save_family", {
      p_id: recordId,
      p_year: periodYear,
      p_payload: payload,
      p_area_id: areaId ?? null,
    });
    if (error) {
      return { status: "error", message: describeDatabaseError(error), values: submittedValues(formData) };
    }
  } else if (recordId) {
    const { data, error } = await auth.supabase
      .from(definition.table)
      .update(values)
      .eq("id", recordId)
      .select("id")
      .maybeSingle();
    if (error) {
      return {
        status: "error",
        message: describeDatabaseError(error),
        values: submittedValues(formData),
      };
    }
    if (!data) {
      return { status: "error", message: "Data tidak ditemukan.", values: submittedValues(formData) };
    }
  } else {
    const { data, error } = await auth.supabase
      .from(definition.table)
      .insert(values)
      .select("id")
      .single();
    if (error || !data) {
      return {
        status: "error",
        message: describeDatabaseError(error),
        values: submittedValues(formData),
      };
    }
  }


  revalidatePath("/admin", "layout");
  const returnTo = safeReturnPath(formData.get("return_to"), definition.path);
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}pesan=${recordId ? "diubah" : "ditambahkan"}`);
}

export async function deleteRecord(
  moduleKey: string,
  recordId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const definition = getModule(moduleKey);
  if (!definition || !UUID_PATTERN.test(recordId)) {
    return { status: "error", message: "Permintaan penghapusan tidak valid." };
  }

  const auth = await requireAdministratorForAction();
  if (!auth.ok) {
    return { status: "error", message: auth.message };
  }

  if (!usesPeriod(definition.key) && (await loadPeriods(auth.supabase))) {
    return { status: "error", message: "Personel dikelola melalui Manajemen Periode." };
  }

  if (definition.softDelete) {
    const { data, error } = await auth.supabase
      .from(definition.table)
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq("id", recordId)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();
    if (error) return { status: "error", message: describeDatabaseError(error) };
    if (!data) return { status: "error", message: "Data tidak ditemukan atau sudah dihapus." };
  } else {
    const { data, error } = await auth.supabase
      .from(definition.table)
      .delete()
      .eq("id", recordId)
      .select("id")
      .maybeSingle();
    if (error) return { status: "error", message: describeDatabaseError(error) };
    if (!data) return { status: "error", message: "Data tidak ditemukan." };
  }


  revalidatePath("/admin", "layout");
  const returnTo = safeReturnPath(formData.get("return_to"), definition.path);
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}pesan=dihapus`);
}

export async function restoreCadre(
  recordId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!UUID_PATTERN.test(recordId)) {
    return { status: "error", message: "Identitas data tidak valid." };
  }
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const { data, error } = await auth.supabase
    .from("cadres")
    .update({ deleted_at: null, is_active: true })
    .eq("id", recordId)
    .select("id")
    .maybeSingle();
  if (error) return { status: "error", message: describeDatabaseError(error) };
  if (!data) return { status: "error", message: "Data tidak ditemukan." };


  revalidatePath("/admin", "layout");
  const returnTo = safeReturnPath(formData.get("return_to"), "/admin/master/kader?tampil=terhapus");
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}pesan=dipulihkan`);
}
