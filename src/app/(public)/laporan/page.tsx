import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingRegion } from "@/components/ui/loading-state";
import { PageSkeleton } from "@/components/ui/loading-skeleton";
import { PrintButton } from "@/components/public/print-button";
import { filtersToQuery } from "@/lib/reports/data";
import type { ReportTable } from "@/lib/reports/types";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { loadPublicReferences } from "@/lib/public/data";
import { loadPublicReport } from "@/lib/public/reports";
import { KbReport } from "@/components/reports/kb-report";
import { PpkbdReport } from "@/components/reports/ppkbd-report";
import { isKbFormatReport, isPpkbdFormatReport } from "@/lib/reports/kb-format";

export const metadata: Metadata = {
  title: "Laporan | BKKBN Way Kandis",
  description: "Laporan pendataan BKKBN Kelurahan Way Kandis",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

function value(params: SearchParams, key: string) {
  const item = params[key];
  return (Array.isArray(item) ? item[0] : item) ?? "";
}

function ReportTableView({ table }: { table: ReportTable }) {
  return (
    <div className="mb-6 break-inside-auto">
      {table.title ? <h3 className="mb-2 font-semibold">{table.title}</h3> : null}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white print:overflow-visible print:rounded-none">
        <table className="w-full text-left text-xs print:text-[8px]">
          <thead className="bg-teal-50 text-teal-950 print:table-header-group">
            <tr>
              {table.columns.map((column) => (
                <th key={column.key} className="whitespace-nowrap border-b border-slate-200 px-2 py-2 font-medium">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table.rows.length === 0 ? (
              <tr>
                <td colSpan={table.columns.length} className="px-2 py-6 text-center text-slate-500">
                  Tidak ada data.
                </td>
              </tr>
            ) : (
              table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="break-inside-avoid">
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
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8 print:max-w-none print:px-0 print:py-0">
      <div className="mb-6 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Laporan</h1>
        <p className="mt-1 text-sm text-slate-600">
          Pilih jenis laporan dan periode, lihat pratinjau, lalu cetak atau unduh dalam format PDF dan Excel.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton kind="report" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const [result, references] = await Promise.all([loadPublicReport(params), loadPublicReferences()]);
  const signers =
    result.ok && isPpkbdFormatReport(result.report)
      ? {
          pkkbd: result.report.signatures.find((item) => item.signerType === "kader_sub_ppkbd")?.name ?? "",
          plkb: result.report.signatures.find((item) => item.signerType === "plkb")?.name ?? "",
        }
      : undefined;

  return (
    <div className="space-y-6">
      <ReportFilterForm
        variant="public"
        cadres={references.options.cadres}
        teams={references.options.tpk_teams}
        signers={signers}
        periods={references.periodYear ? [{ year: references.periodYear, is_active: true, structure: references.structure }] : undefined}
        values={{
          jenis: value(params, "jenis"),
          tahun: references.periodYear ? String(references.periodYear) : value(params, "tahun"),
          bulan: value(params, "bulan"),
          bulan_dari: value(params, "bulan_dari"),
          bulan_sampai: value(params, "bulan_sampai"),
          rt: value(params, "rt"),
          kader: value(params, "kader"),
          tim: value(params, "tim"),
        }}
      />

      <LoadingRegion variant="report">
      {!result.ok ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {result.message}
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-4 print:border-0 print:p-0">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between print:block">
              <div className={isKbFormatReport(result.report) || isPpkbdFormatReport(result.report) ? "print:hidden" : "print:text-center"}>
                <h2 className="text-lg font-semibold">{result.report.title}</h2>
                <p className="text-sm text-slate-600">
                  {[result.report.period, ...result.report.filters].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Provinsi {result.report.region.province} · Kabupaten/Kota {result.report.region.city} · Kecamatan {result.report.region.district} · Kelurahan {result.report.region.village}
                  {result.report.region.environment ? ` · Lingkungan ${result.report.region.environment}` : ""}
                  {result.report.region.rt ? ` · RT ${result.report.region.rt}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <PrintButton />
                <a
                  href={`/laporan/ekspor?${filtersToQuery(result.filters).toString()}&format=pdf`}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#003f5a] px-4 text-sm font-medium text-[#003f5a] hover:bg-[#eff5ef]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">picture_as_pdf</span>
                  Ekspor PDF
                </a>
                <a
                  href={`/laporan/ekspor?${filtersToQuery(result.filters).toString()}&format=xlsx`}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#003f5a] px-4 text-sm font-medium text-[#003f5a] hover:bg-[#eff5ef]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">table_view</span>
                  Ekspor Excel
                </a>
                <Link
                  href={`/laporan/ekspor?${filtersToQuery(result.filters).toString()}&format=pdf&tampil=inline`}
                  target="_blank"
                  className="inline-flex h-9 items-center px-2 text-sm text-[#003f5a] hover:underline"
                >
                  Buka PDF
                </Link>
              </div>
            </div>
          </section>

          {isPpkbdFormatReport(result.report) ? (
            <PpkbdReport report={result.report} />
          ) : isKbFormatReport(result.report) ? (
            <KbReport report={result.report} />
          ) : (
            <>
              {result.report.tables.map((table, index) => (
                <ReportTableView key={index} table={table} />
              ))}
              <section>
                <h2 className="mb-3 text-lg font-semibold">Rekapitulasi</h2>
                {result.report.summary.map((table, index) => (
                  <ReportTableView key={index} table={table} />
                ))}
              </section>
              <section className="grid gap-6 pt-6 sm:grid-cols-2">
                {result.report.signatures.map((signature) => (
                  <div key={signature.signerType} className="text-center text-sm">
                    <p>Mengetahui,</p>
                    <p>{signature.position}</p>
                    <div className="h-20" />
                    <p className="font-semibold underline">{signature.name || "(....................................)"}</p>
                  </div>
                ))}
              </section>
              <p className="hidden text-center text-[10px] text-slate-500 print:block">
                Gambar tanda tangan disertakan pada berkas Ekspor PDF.
              </p>
            </>
          )}
        </>
      )}
      </LoadingRegion>
    </div>
  );
}
