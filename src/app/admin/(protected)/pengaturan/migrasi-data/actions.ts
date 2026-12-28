"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { importMigrationPlan, type ImportResult } from "@/lib/migration/import";
import { loadPeriods } from "@/lib/periods/data";
import {
  LEGACY_SOURCES,
  SOURCE_LABELS,
  fetchLegacy,
  type LegacySource,
} from "@/lib/migration/legacy";
import { buildMigrationPlan, type LegacyData, type MigrationPlan } from "@/lib/migration/plan";
import {
  SNAPSHOT_PATTERN,
  createReconciliationWorkbook,
  type Snapshot,
} from "@/lib/migration/snapshot";

export type MigrationState = {
  status: "idle" | "preview" | "imported" | "error";
  message?: string;
  snapshotPath?: string;
  reportYear?: number;
  sourceCounts?: MigrationPlan["sourceCounts"];
  sourceErrors?: { source: string; error: string }[];
  planned?: { label: string; count: number }[];
  issueSummary?: { action: string; count: number }[];
  issueSamples?: MigrationPlan["issues"];
  issueCount?: number;
  results?: ImportResult[];
  reconciliationPath?: string;
  previewPath?: string;
};

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function loadSnapshot(supabase: SupabaseClient, path: string): Promise<Snapshot | null> {
  if (!SNAPSHOT_PATTERN.test(path)) return null;
  const { data, error } = await supabase.storage.from("legacy-sources").download(path);
  if (error || !data) return null;
  try {
    const snapshot = JSON.parse(await data.text()) as Snapshot;
    return snapshot.version === 1 ? snapshot : null;
  } catch {
    return null;
  }
}

function summarize(plan: MigrationPlan) {
  const issueCounts = new Map<string, number>();
  for (const issue of plan.issues) issueCounts.set(issue.action, (issueCounts.get(issue.action) ?? 0) + 1);
  return {
    sourceCounts: plan.sourceCounts,
    planned: [
      { label: "Kader", count: plan.cadres.length },
      { label: "Tim TPK", count: plan.teams.length },
      { label: "Pendampingan TPK", count: plan.tpk.length },
      { label: "Akseptor KB", count: plan.acceptors.length },
      { label: "Keluarga / Data Kerja", count: plan.families.length },
      { label: `Kesertaan KB tahun ${plan.reportYear}`, count: plan.families.length },
    ],
    issueSummary: [...issueCounts.entries()].map(([action, count]) => ({ action, count })),
    issueSamples: plan.issues.filter((issue) => issue.action !== "diimpor dengan penyesuaian").slice(0, 50),
    issueCount: plan.issues.length,
  };
}

export async function previewMigration(_previous: MigrationState, formData: FormData): Promise<MigrationState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const yearText = String(formData.get("tahun") ?? "");
  if (!/^\d{4}$/.test(yearText) || Number(yearText) < 1900 || Number(yearText) > 2200) {
    return { status: "error", message: "Tahun laporan kesertaan KB tidak valid." };
  }
  const reportYear = Number(yearText);

  const sources: LegacyData = {};
  const sourceErrors: Snapshot["sourceErrors"] = {};
  const online = (Object.keys(LEGACY_SOURCES) as LegacySource[]).filter((source) => source !== "pendataan");

  const fetched = await Promise.all(online.map(async (source) => ({ source, result: await fetchLegacy(source) })));
  for (const { source, result } of fetched) {
    if (result.error) sourceErrors[source] = result.error;
    else sources[source] = result.rows;
  }

  const uploadedFileName: string | undefined = undefined;

  if (Object.keys(sources).length === 0) {
    return {
      status: "error",
      message: "Tidak ada sumber data lama yang dapat dibaca.",
      sourceErrors: Object.entries(sourceErrors).map(([source, error]) => ({
        source: SOURCE_LABELS[source as LegacySource],
        error: error ?? "",
      })),
    };
  }

  const snapshot: Snapshot = {
    version: 1,
    createdAt: new Date().toISOString(),
    reportYear,
    sources,
    sourceErrors,
    uploadedFileName,
  };
  const snapshotPath = `snapshots/${stamp()}.json`;
  const { error: uploadError } = await auth.supabase.storage
    .from("legacy-sources")
    .upload(snapshotPath, JSON.stringify(snapshot), { contentType: "application/json", upsert: false });
  if (uploadError) {
    return {
      status: "error",
      message: /bucket/i.test(uploadError.message)
        ? "Bucket salinan sumber data lama belum tersedia. Jalankan migration 202612220003_legacy_snapshot_storage.sql terlebih dahulu."
        : "Salinan sumber data lama tidak dapat disimpan, sehingga pratinjau dihentikan.",
    };
  }

  const plan = buildMigrationPlan(sources, reportYear);
  const previewPath = `reconciliation/pratinjau-${stamp()}.xlsx`;
  const workbook = await createReconciliationWorkbook(snapshot, plan, null);
  const { error: previewError } = await auth.supabase.storage
    .from("legacy-sources")
    .upload(previewPath, workbook, {
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      upsert: false,
    });

  return {
    status: "preview",
    message: "Pratinjau selesai. Salinan sumber data lama telah disimpan. Belum ada data yang ditulis ke tabel.",
    snapshotPath,
    reportYear,
    previewPath: previewError ? undefined : previewPath,
    sourceErrors: Object.entries(sourceErrors).map(([source, error]) => ({
      source: SOURCE_LABELS[source as LegacySource],
      error: error ?? "",
    })),
    ...summarize(plan),
  };
}

export async function runMigration(_previous: MigrationState, formData: FormData): Promise<MigrationState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const periods = await loadPeriods(auth.supabase);
  if (periods && periods.activeYear !== 2026) {
    return { status: "error", message: "Impor data lama hanya dapat dijalankan saat periode 2026 aktif." };
  }

  const snapshotPath = String(formData.get("snapshot") ?? "");
  if (formData.get("konfirmasi") !== "on") {
    return { ..._previous, status: "preview", message: "Centang konfirmasi sebelum menjalankan impor." };
  }

  const snapshot = await loadSnapshot(auth.supabase, snapshotPath);
  if (!snapshot) {
    return { status: "error", message: "Salinan sumber tidak ditemukan. Buat pratinjau ulang." };
  }

  const plan = buildMigrationPlan(snapshot.sources, snapshot.reportYear);
  let results: ImportResult[];
  try {
    results = await importMigrationPlan(auth.supabase, plan);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Impor tidak dapat dijalankan.",
    };
  }

  const reconciliationPath = `reconciliation/hasil-${stamp()}.xlsx`;
  const workbook = await createReconciliationWorkbook(snapshot, plan, results);
  const { error: reconciliationError } = await auth.supabase.storage
    .from("legacy-sources")
    .upload(reconciliationPath, workbook, {
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      upsert: false,
    });

  const failed = results.reduce((sum, result) => sum + result.failed, 0);

  revalidatePath("/admin", "layout");
  return {
    status: "imported",
    message:
      failed > 0
        ? `Impor selesai dengan ${failed} baris gagal. Periksa berkas rekonsiliasi.`
        : "Impor selesai. Data yang sudah ada tidak ditimpa.",
    snapshotPath,
    reportYear: snapshot.reportYear,
    results,
    reconciliationPath: reconciliationError ? undefined : reconciliationPath,
    sourceErrors: Object.entries(snapshot.sourceErrors).map(([source, error]) => ({
      source: SOURCE_LABELS[source as LegacySource],
      error: error ?? "",
    })),
    ...summarize(plan),
  };
}
