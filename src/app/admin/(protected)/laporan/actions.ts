"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/admin/(protected)/actions";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { buildReport, resolveReportFilters } from "@/lib/reports/data";
import { createPdfReport } from "@/lib/reports/pdf";
import { defaultArchiveTitle, reportFilterNames } from "@/lib/reports/filename";
import { describeDatabaseError } from "@/lib/supabase/errors";

export async function archiveReport(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const params = new URLSearchParams();
  for (const key of ["jenis", "tahun", "bulan", "bulan_dari", "bulan_sampai", "kader", "tim", "rt"]) {
    const value = formData.get(key);
    if (typeof value === "string" && value) params.set(key, value);
  }
  for (const key of ["nama_pkkbd", "nama_plkb"]) {
    const value = formData.get(key);
    if (typeof value === "string") params.set(key, value);
  }
  const { filters } = await resolveReportFilters(auth.supabase, params);
  if ("error" in filters) return { status: "error", message: filters.error };

  let title = String(formData.get("judul") ?? "").trim().slice(0, 200);

  let pdf: Uint8Array;
  let report;
  try {
    report = await buildReport(auth.supabase, filters);
    pdf = await createPdfReport(report);
  } catch {
    return { status: "error", message: "Laporan tidak dapat dibuat untuk diarsipkan." };
  }

  if (!title) {
    const { cadreName, teamName } = await reportFilterNames(auth.supabase, filters);
    title = defaultArchiveTitle(filters, {
      cadreName,
      teamName,
      period: report.period,
      ppkbdMonthLabel: report.ppkbdFormat?.monthLabel,
    });
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = `${filters.type}/${filters.year}/${filters.type}-${stamp}.pdf`;
  const { error: uploadError } = await auth.supabase.storage
    .from("reports")
    .upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) {
    return {
      status: "error",
      message: /bucket/i.test(uploadError.message)
        ? "Bucket arsip laporan belum tersedia. Pastikan migration Storage sudah dijalankan."
        : "Berkas laporan tidak dapat disimpan ke penyimpanan.",
    };
  }

  const { data, error } = await auth.supabase
    .from("report_archives")
    .insert({
      report_type: filters.type,
      report_year: filters.year,
      report_period: report.period,
      title,
      storage_path: path,
      generated_by: auth.profile.userId,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      status: "error",
      message: `Catatan arsip tidak dapat disimpan: ${describeDatabaseError(error)}`,
    };
  }


  revalidatePath("/admin", "layout");
  redirect("/admin/arsip-laporan?pesan=diarsipkan");
}
