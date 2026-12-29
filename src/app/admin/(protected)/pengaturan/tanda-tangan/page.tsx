import { PeriodFilterSkeleton, SignatureSkeleton } from "@/components/ui/loading-skeleton";
import { LoadingRegion } from "@/components/ui/loading-state";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorNotice, Notice } from "@/components/admin/notice";
import { SignatureEditForm, SignatureUploadForm } from "@/components/admin/signature-forms";
import { requireAdministrator } from "@/lib/auth/administrator";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { PeriodFilterBar } from "@/components/admin/period-filter";
import { PeriodSignatures, type SignatureRow } from "@/components/admin/period-signatures";
import { loadPeriodContext, loadPeriods, resolvePeriod } from "@/lib/periods/data";
import { signatureUrls } from "@/lib/periods/personnel";
import { assignedAreaIds, roleLabel, summarizeAreas } from "@/lib/periods/shared";

export const metadata: Metadata = {
  title: "Tanda Tangan | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

const typeLabels: Record<string, string> = {
  kader_sub_ppkbd: "Kader Sub PPKBD",
  plkb: "PLKB",
};

export default function SignaturePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Pengaturan Tanda Tangan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gambar tanda tangan disimpan pada bucket privat dan dicantumkan pada laporan PDF. Gunakan berkas PNG atau JPEG maksimal 2 MB.
        </p>
      </div>
      <Suspense fallback={<><PeriodFilterSkeleton /><SignatureSkeleton /></>}>
        <SignatureContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SignatureContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdministrator();
  const params = await searchParams;
  const supabase = await createClient();
  const periods = await loadPeriods(supabase);
  if (periods) {
    const period = resolvePeriod(periods, params.tahun);
    const context = await loadPeriodContext(supabase, period.year);
    const urls = await signatureUrls(supabase, [
      ...context.officials.map((item) => item.signature_path),
      ...context.cadres.map((item) => item.signature_path),
    ]);
    const officials: SignatureRow[] = (["ppkbd", "plkb"] as const).flatMap((role) => {
      const item = context.officials.find((official) => official.role === role);
      if (!item) return [];
      return [{
        kind: role,
        id: item.official_id,
        name: item.name,
        label: roleLabel(context.structure, role),
        url: item.signature_path ? urls[item.signature_path] ?? null : null,
        hasSignature: Boolean(item.signature_path),
      }];
    });
    const cadres: SignatureRow[] = context.cadres.map((item) => {
      const area = summarizeAreas(assignedAreaIds(item), context.areaById).label;
      return {
        kind: "cadre",
        id: item.cadre_id,
        name: item.name,
        label: area || "Kader",
        url: item.signature_path ? urls[item.signature_path] ?? null : null,
        hasSignature: Boolean(item.signature_path),
      };
    });
    return (
      <div>
        <PeriodFilterBar action="/admin/pengaturan/tanda-tangan" periods={periods.periods} period={period} />
        <LoadingRegion variant="signature">
          <PeriodSignatures key={period.year} year={period.year} structure={context.structure} officials={officials} cadres={cadres} />
        </LoadingRegion>
      </div>
    );
  }
  const { data, error } = await supabase
    .from("signature_settings")
    .select("id, signer_type, signer_name, signer_position, storage_path, is_active, created_at")
    .order("signer_type")
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: false });

  const { data: cadreRows, error: cadreError } = await supabase
    .from("cadres")
    .select("name, cadre_type, is_active, deleted_at")
    .is("deleted_at", null)
    .eq("is_active", true)
    .order("name");

  const cadreNames = Array.from(
    new Set(
      (cadreRows ?? [])
        .filter((row) => {
          const type = String(row.cadre_type ?? "").toLowerCase().replace(/\s+/g, "");
          return !type || type.includes("subppkbd");
        })
        .map((row) => String(row.name).trim())
        .filter(Boolean),
    ),
  );

  const rows = await Promise.all(
    (data ?? []).map(async (row) => {
      const { data: signed } = await supabase.storage
        .from("signatures")
        .createSignedUrl(row.storage_path, 300);
      return { ...row, url: signed?.signedUrl ?? null };
    }),
  );

  return (
    <div className="space-y-6">
      <Notice code={params.pesan} />
      {error ? <ErrorNotice message={describeDatabaseError(error)} /> : null}
      {cadreError ? <ErrorNotice message={`Daftar kader tidak dapat dimuat. ${describeDatabaseError(cadreError)}`} /> : null}
      <section className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Unggah tanda tangan</h2>
        <SignatureUploadForm cadres={cadreNames} />
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Daftar tanda tangan</h2>
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Belum ada tanda tangan yang diunggah.
          </p>
        ) : (
          rows.map((row) => (
            <article key={row.id} className="grid gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-[220px_1fr]">
              <div>
                <p className="text-sm font-medium">{typeLabels[row.signer_type] ?? row.signer_type}</p>
                <p className={`text-xs ${row.is_active ? "text-emerald-700" : "text-muted-foreground"}`}>
                  {row.is_active ? "Aktif" : "Tidak aktif"}
                </p>
                <div className="mt-3 flex h-28 items-center justify-center rounded-lg border border-border bg-white p-2">
                  {row.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.url} alt={`Tanda tangan ${row.signer_name}`} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-muted-foreground">Gambar tidak dapat dimuat</span>
                  )}
                </div>
              </div>
              <SignatureEditForm
                id={row.id}
                signerName={row.signer_name}
                signerPosition={row.signer_position}
                isActive={row.is_active}
                signerType={row.signer_type}
                cadres={cadreNames}
              />
            </article>
          ))
        )}
      </section>
    </div>
  );
}
