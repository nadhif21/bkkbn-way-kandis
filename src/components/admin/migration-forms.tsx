"use client";

import { useActionState } from "react";
import {
  previewMigration,
  runMigration,
  type MigrationState,
} from "@/app/admin/(protected)/pengaturan/migrasi-data/actions";

const initialState: MigrationState = { status: "idle" };
const downloadHref = (path: string) => `/admin/pengaturan/migrasi-data/unduh?berkas=${encodeURIComponent(path)}`;

const inputClass = "h-9 rounded-lg border border-input bg-background px-3 text-sm";

function Table({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-medium">{header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-1.5 align-top">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MigrationForms({ files }: { files: { name: string; path: string; createdAt: string }[] }) {
  const [preview, previewAction, previewPending] = useActionState(previewMigration, initialState);
  const [imported, importAction, importPending] = useActionState(runMigration, initialState);
  const state = imported.status === "imported" && imported.snapshotPath === preview.snapshotPath ? imported : preview;
  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <form action={previewAction} className="space-y-4 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">1. Pratinjau dan salin sumber</h2>
        <p className="text-sm text-muted-foreground">
          Data dibaca dari layanan Google Apps Script milik website lama tanpa mengubahnya. Salinan sumber disimpan di penyimpanan privat sebelum impor.
        </p>
        <div>
          <label htmlFor="migration-year" className="mb-1 block text-xs font-medium text-muted-foreground">
            Tahun laporan kesertaan KB
          </label>
          <input id="migration-year" name="tahun" inputMode="numeric" defaultValue={currentYear} className={`${inputClass} w-32`} />
        </div>
        <button
          type="submit"
          disabled={previewPending}
          className="inline-flex h-9 items-center rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {previewPending ? "Membaca sumber..." : "Buat pratinjau"}
        </button>
      </form>

      {state.message ? (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-300 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </div>
      ) : null}

      {state.sourceErrors && state.sourceErrors.length > 0 ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">Sumber yang tidak dapat dibaca:</p>
          <ul className="mt-1 list-disc pl-5">
            {state.sourceErrors.map((item) => (
              <li key={item.source}>{item.source}: {item.error}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {state.sourceCounts ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Jumlah baris sumber</h2>
          <Table
            headers={["Sumber", "Jumlah baris", "Baris kosong", "Baris berisi", "Tercakup rencana", "Ditahan"]}
            rows={state.sourceCounts.map((item) => [item.source, item.rows, item.blank, item.candidates, item.source === "Data Kerja SUB PPKBD" ? "Pembanding" : item.planned, item.held])}
          />
        </section>
      ) : null}

      {state.planned ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Rencana data tujuan</h2>
          <Table headers={["Data tujuan", "Jumlah"]} rows={state.planned.map((item) => [item.label, item.count])} />
        </section>
      ) : null}

      {state.issueSummary ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Temuan pemeriksaan ({state.issueCount})</h2>
          <Table headers={["Tindakan", "Jumlah"]} rows={state.issueSummary.map((item) => [item.action, item.count])} />
          {state.previewPath || state.reconciliationPath ? (
            <a
              href={downloadHref((state.reconciliationPath ?? state.previewPath) as string)}
              className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted"
            >
              Unduh berkas rekonsiliasi lengkap (XLSX)
            </a>
          ) : null}
          {state.issueSamples && state.issueSamples.length > 0 ? (
            <Table
              headers={["Sumber", "Baris", "Kolom", "Temuan", "Tindakan"]}
              rows={state.issueSamples.map((issue) => [issue.source, issue.row || "", issue.field, issue.issue, issue.action])}
            />
          ) : null}
        </section>
      ) : null}

      {preview.status === "preview" && preview.snapshotPath && state.status !== "imported" ? (
        <form action={importAction} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold">2. Impor ke database</h2>
          <p className="text-sm text-muted-foreground">
            Impor hanya menambahkan data. Data yang sudah ada dengan identitas yang sama dilewati dan tidak ditimpa. Baris yang ditahan tidak diimpor dan tercatat dalam berkas rekonsiliasi.
          </p>
          <input type="hidden" name="snapshot" value={preview.snapshotPath} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="konfirmasi" required className="size-4" />
            Saya telah memeriksa pratinjau dan menyetujui impor data lama.
          </label>
          <button
            type="submit"
            disabled={importPending}
            className="inline-flex h-9 items-center rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {importPending ? "Mengimpor..." : "Jalankan impor"}
          </button>
        </form>
      ) : null}

      {state.results ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Hasil impor</h2>
          <Table
            headers={["Tabel", "Direncanakan", "Ditambahkan", "Sudah ada", "Gagal", "Jumlah setelah impor"]}
            rows={state.results.map((result) => [result.table, result.planned, result.inserted, result.existing, result.failed, result.totalAfter ?? "-"])}
          />
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-semibold">Salinan sumber dan berkas rekonsiliasi</h2>
        {files.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada berkas tersimpan.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {files.map((file) => (
              <li key={file.path} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <a href={downloadHref(file.path)} className="break-all text-teal-700 hover:underline">{file.path}</a>
                <span className="text-xs text-muted-foreground">
                  {file.createdAt ? `${new Date(file.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
