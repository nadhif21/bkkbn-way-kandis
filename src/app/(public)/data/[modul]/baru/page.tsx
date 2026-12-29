import { FormSkeleton } from "@/components/ui/loading-skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicRecordForm } from "@/components/public/public-record-form";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { loadPublicReferences } from "@/lib/public/data";
import { getPublicModule, publicFields, publicListPath, publicModuleFor } from "@/lib/public/modules";
import { periodModule } from "@/lib/periods/modules";

export const metadata: Metadata = {
  title: "Mendata | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ modul: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <Suspense fallback={<FormSkeleton />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ modul: string }>; searchParams: Promise<SearchParams> }) {
  const { modul } = await params;
  const base = getPublicModule(modul);
  if (!base) notFound();
  const query = await searchParams;
  const references = await loadPublicReferences();
  const publicModule = publicModuleFor(base, references.structure);
  const definition = references.periodYear ? periodModule(base.definition, references.structure) : base.definition;
  const initialValues: Record<string, string> = {};
  for (const field of definition.fields) {
    const value = query[field.name];
    const text = Array.isArray(value) ? value[0] : value;
    if (!text) continue;
    if (field.type === "reference" && UUID_PATTERN.test(text)) initialValues[field.name] = text;
    if (field.name === "report_year" && /^\d{4}$/.test(text)) initialValues[field.name] = text;
  }
  if (publicModule.key === "kb" && !initialValues.report_year) initialValues.report_year = "2026";

  const listPath = publicListPath(publicModule.key);

  return (
    <>
      <div className="mb-6">
        <Link href={listPath} className="text-sm text-teal-700 hover:underline">
          ← Kembali ke {publicModule.cardTitle}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Mendata: {publicModule.definition.singular}</h1>
        {references.periodYear ? (
          <p className="mt-2 inline-flex rounded-full bg-[#dce4df] px-3 py-1 text-xs font-semibold text-[#134235]">Periode {references.periodYear}</p>
        ) : null}
        <p className="mt-1 text-sm text-slate-600">Kolom bertanda * wajib diisi.</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        {!references.ok ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {references.message ?? "Pilihan data tidak dapat dimuat."}
          </div>
        ) : (
          <PublicRecordForm
            moduleKey={publicModule.key}
            recordId={null}
            fields={publicFields(definition, false)}
            periodYear={references.periodYear}
            initialValues={initialValues}
            referenceOptions={references.options}
            cancelHref={listPath}
          />
        )}
      </div>
    </>
  );
}
