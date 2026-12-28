import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArchiveForm } from "@/components/admin/archive-form";
import { ErrorNotice } from "@/components/admin/notice";
import { requireAdministrator } from "@/lib/auth/administrator";
import { loadReferenceOptions } from "@/lib/modules/references";
import { buildReport, filtersToQuery, resolveReportFilters } from "@/lib/reports/data";
import { cadreOptions, loadPeriodContext, resolvePeriod, teamOptions } from "@/lib/periods/data";
import type { ReportTable } from "@/lib/reports/types";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { createClient } from "@/lib/supabase/server";
import { KbReport } from "@/components/reports/kb-report";
import { PpkbdReport } from "@/components/reports/ppkbd-report";
import { isKbFormatReport, isPpkbdFormatReport } from "@/lib/reports/kb-format";
import { defaultArchiveTitle } from "@/lib/reports/filename";
import { ReportExportLinks } from "@/components/reports/report-export-links";
import { PrintButton } from "@/components/public/print-button";
import { LoadingRegion } from "@/components/ui/loading-state";
import { PageSkeleton } from "@/components/ui/loading-skeleton";

export const metadata: Metadata = {
  title: "Laporan | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default function ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <div className="mb-6 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Laporan dan Ekspor</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pilih jenis laporan dan periode, lihat pratinjau, lalu ekspor ke Excel atau PDF. PDF menyertakan tanda tangan aktif.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton kind="report" />}>
        <ReportContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function PreviewTable({ table, limit }: { table: ReportTable; limit?: number }) {
  const rows = limit ? table.rows.slice(0, limit) : table.rows;
  return (
    <div className="mb-6">
      {table.title ? <h3 className="mb-2 font-semibold">{table.title}</h3> : null}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="bg-teal-50 text-teal-950">
            <tr>
              {table.columns.map((column) => (
                <th key={column.key} className="whitespace-nowrap border-b border-border px-2 py-2 font-medium">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={table.columns.length} className="px-2 py-6 text-center text-muted-foreground">
                  Tidak ada data.
                </td>
              </tr>
            ) : (
              rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {table.columns.map((column, columnIndex) => (
                    <td key={column.key} className={`px-2 py-1.5 ${column.align === "center" ? "text-center" : ""}`}>
                      {String(row[columnIndex] ?? "")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {limit && table.rows.length > limit ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Pratinjau menampilkan {limit} dari {table.rows.length} baris. Berkas ekspor memuat seluruh data.
        </p>
      ) : null}
    </div>
  );
}

async function ReportContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdministrator();
  const params = await searchParams;
  const supabase = await createClient();
  const { filters, periods } = await resolveReportFilters(supabase, params);
  const periodYear = periods ? resolvePeriod(periods, params.tahun).year : null;
  const context = periodYear ? await loadPeriodContext(supabase, periodYear) : null;
  const [cadres, teams] = context
    ? [cadreOptions(context), teamOptions(context)]
    : await Promise.all([
        loadReferenceOptions(supabase, "cadres"),
        loadReferenceOptions(supabase, "tpk_teams"),
      ]);

  const value = (key: string) => {
    const item = params[key];
    return (Array.isArray(item) ? item[0] : item) ?? "";
  };


  let report = null;
  let reportError: string | null = null;
  if ("error" in filters) {
    reportError = filters.error;
  } else {
    try {
      report = await buildReport(supabase, filters);
    } catch {
      reportError = "Laporan tidak dapat dimuat. Pastikan migration database sudah dijalankan.";
    }
  }

  const archiveTitle =
    report && !("error" in filters)
      ? defaultArchiveTitle(filters, {
          cadreName: filters.cadreId ? cadres.find((cadre) => cadre.value === filters.cadreId)?.label : undefined,
          teamName: filters.teamId ? teams.find((team) => team.value === filters.teamId)?.label : undefined,
          period: report.period,
          ppkbdMonthLabel: report.ppkbdFormat?.monthLabel,
        })
      : "";

  const query = "error" in filters ? new URLSearchParams() : filtersToQuery(filters);
  const hiddenFilters: Record<string, string> = {};
  query.forEach((item, key) => {
    hiddenFilters[key] = item;
  });
  const archiveKey = new URLSearchParams(query);
  archiveKey.delete("nama_pkkbd");
  archiveKey.delete("nama_plkb");
  const signers =
    report && isPpkbdFormatReport(report)
      ? {
          pkkbd: report.signatures.find((item) => item.signerType === "kader_sub_ppkbd")?.name ?? "",
          plkb: report.signatures.find((item) => item.signerType === "plkb")?.name ?? "",
        }
      : undefined;

  return (
    <div className="space-y-6">
      <ReportFilterForm
        variant="admin"
        cadres={cadres}
        teams={teams}
        signers={signers}
        periods={periods?.periods.map(({ year, is_active }) => ({ year, is_active }))}
        values={{
          jenis: value("jenis"),
          tahun: periodYear ? String(periodYear) : value("tahun"),
          bulan: value("bulan"),
          bulan_dari: value("bulan_dari"),
          bulan_sampai: value("bulan_sampai"),
          rt: value("rt"),
          kader: value("kader"),
          tim: value("tim"),
        }}
      />

      <LoadingRegion variant="report">
      {reportError ? <ErrorNotice message={reportError} /> : null}

      {report && !("error" in filters) ? (
        <>
          <section className={isKbFormatReport(report) || isPpkbdFormatReport(report) ? "rounded-xl border border-border bg-card p-4 print:hidden" : "rounded-xl border border-border bg-card p-4"}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-semibold">{report.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {[report.period, ...report.filters].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tanda tangan aktif:{" "}
                  {report.signatures
                    .map((signature) => `${signature.position}${signature.image ? "" : " (gambar belum tersedia)"}`)
                    .join(", ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isKbFormatReport(report) || isPpkbdFormatReport(report) ? <PrintButton /> : null}
                <ReportExportLinks
                  base={`/admin/laporan/ekspor?${query.toString()}`}
                  excelClassName="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted"
                  pdfClassName="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted"
                />
              </div>
            </div>
            <div className="mt-4 border-t border-border pt-4">
              <ArchiveForm
                key={archiveKey.toString()}
                filters={hiddenFilters}
                defaultTitle={archiveTitle}
              />
            </div>
          </section>

          {isPpkbdFormatReport(report) ? (
            <div className="rounded-xl border border-border bg-white print:rounded-none print:border-0">
              <PpkbdReport report={report} />
            </div>
          ) : isKbFormatReport(report) ? (
            <div className="rounded-xl border border-border bg-white print:rounded-none print:border-0">
              <KbReport report={report} />
            </div>
          ) : (
            <>
              {report.tables.map((table, index) => (
                <PreviewTable key={index} table={table} limit={100} />
              ))}
              <section>
                <h2 className="mb-3 text-lg font-semibold">Rekapitulasi</h2>
                {report.summary.map((table, index) => (
                  <PreviewTable key={index} table={table} />
                ))}
              </section>
            </>
          )}
          <p className="text-sm print:hidden">
            <Link href="/admin/arsip-laporan" className="text-teal-700 hover:underline">
              Lihat arsip laporan
            </Link>
          </p>
        </>
      ) : null}
      </LoadingRegion>
    </div>
  );
}
