import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ErrorNotice, Notice } from "@/components/admin/notice";
import { requireAdministrator } from "@/lib/auth/administrator";
import { reportTypeLabel } from "@/lib/reports/types";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import { LoadingRegion } from "@/components/ui/loading-state";
import { TableSkeleton } from "@/components/ui/loading-skeleton";

export const metadata: Metadata = {
  title: "Arsip Laporan | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

export default function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Arsip Laporan</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dokumen PDF yang telah disimpan. Isi arsip tidak berubah ketika data sumber diperbarui.
          </p>
        </div>
        <Link href="/admin/laporan" className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted">
          Buat laporan
        </Link>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <ArchiveContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ArchiveContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdministrator();
  const params = await searchParams;
  const get = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const page = Math.max(1, Number.parseInt(get("halaman") || "1", 10) || 1);
  const type = get("jenis");
  const year = get("tahun");

  const supabase = await createClient();
  let query = supabase
    .from("report_archives")
    .select("id, report_type, report_year, report_period, title, storage_path, generated_at, generator:profiles(full_name)", {
      count: "exact",
    })
    .not("report_type", "in", "(baduta-balita,ibu-hamil)")
    .order("generated_at", { ascending: false });
  if (type) query = query.eq("report_type", type);
  if (/^\d{4}$/.test(year)) query = query.eq("report_year", Number(year));
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <>
      <Notice code={params.pesan} />
      {error ? <ErrorNotice message={describeDatabaseError(error)} /> : null}
      <RealtimeFilterForm className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="archive-type" className="mb-1 block text-xs font-medium text-muted-foreground">Jenis</label>
          <input id="archive-type" name="jenis" defaultValue={type} className="h-9 rounded-lg border border-input bg-background px-3 text-sm" />
        </div>
        <div>
          <label htmlFor="archive-year" className="mb-1 block text-xs font-medium text-muted-foreground">Tahun</label>
          <input id="archive-year" name="tahun" defaultValue={year} inputMode="numeric" className="h-9 w-28 rounded-lg border border-input bg-background px-3 text-sm" />
        </div>
      </RealtimeFilterForm>
      <LoadingRegion>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Judul</th>
              <th className="px-3 py-2 font-medium">Jenis</th>
              <th className="px-3 py-2 font-medium">Tahun</th>
              <th className="px-3 py-2 font-medium">Periode</th>
              <th className="px-3 py-2 font-medium">Dibuat</th>
              <th className="px-3 py-2 font-medium">Oleh</th>
              <th className="px-3 py-2 text-right font-medium">Berkas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {!data || data.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Belum ada arsip laporan.</td>
              </tr>
            ) : (
              data.map((row) => {
                const generator = Array.isArray(row.generator) ? row.generator[0] : row.generator;
                return (
                  <tr key={row.id}>
                    <td className="px-3 py-2">{row.title}</td>
                    <td className="px-3 py-2">{reportTypeLabel(row.report_type)}</td>
                    <td className="px-3 py-2">{row.report_year}</td>
                    <td className="px-3 py-2">{row.report_period ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {new Date(row.generated_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB
                    </td>
                    <td className="px-3 py-2">{(generator as { full_name?: string } | null)?.full_name ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <a
                        href={`/admin/arsip-laporan/${row.id}/unduh`}
                        className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-teal-700 hover:bg-muted"
                      >
                        Unduh PDF
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Navigasi halaman">
          {page > 1 ? <Link href={`?halaman=${page - 1}`} className="rounded-lg border px-3 py-1.5">Sebelumnya</Link> : <span />}
          <span className="text-muted-foreground">Halaman {page} dari {totalPages}</span>
          {page < totalPages ? <Link href={`?halaman=${page + 1}`} className="rounded-lg border px-3 py-1.5">Berikutnya</Link> : <span />}
        </nav>
      ) : null}
      </LoadingRegion>
    </>
  );
}
