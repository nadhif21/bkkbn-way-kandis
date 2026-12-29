import { FormSkeleton } from "@/components/ui/loading-skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicRecordForm } from "@/components/public/public-record-form";
import { getPublicRecord, identityValue, loadPublicReferences } from "@/lib/public/data";
import { getPublicModule, publicFields, publicListPath, publicModuleFor } from "@/lib/public/modules";
import { monthFormValues, periodModule } from "@/lib/periods/modules";

export const metadata: Metadata = {
  title: "Ubah Data | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

function toInputValue(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

export default function Page({ params }: { params: Promise<{ modul: string; id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <Suspense fallback={<FormSkeleton />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: { params: Promise<{ modul: string; id: string }> }) {
  const { modul, id } = await params;
  const base = getPublicModule(modul);
  if (!base) notFound();

  const [record, references] = await Promise.all([getPublicRecord(base.key, id), loadPublicReferences()]);
  const publicModule = publicModuleFor(base, references.structure);
  if (!record.ok && record.notFound) notFound();
  const listPath = publicListPath(publicModule.key);

  const definition = references.periodYear ? periodModule(base.definition, references.structure) : base.definition;
  const initialValues: Record<string, string> = {};
  if (record.ok) {
    for (const field of definition.fields) initialValues[field.name] = toInputValue(record.row[field.name]);
    Object.assign(initialValues, monthFormValues(definition.fields, initialValues));
  }

  const locked: string[] = [];
  if (record.ok && publicModule.key === "kb") {
    const family = record.row.family as { husband_name?: string; wife_name?: string } | undefined;
    locked.push(`Keluarga: ${family?.husband_name ?? ""} / ${family?.wife_name ?? ""}`, `Tahun laporan: ${String(record.row.report_year ?? "")}`);
  }

  return (
    <>
      <div className="mb-6">
        <Link href={listPath} className="text-sm text-teal-700 hover:underline">
          ← Kembali ke {publicModule.cardTitle}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Ubah {publicModule.definition.singular}</h1>
        {references.periodYear ? (
          <p className="mt-2 inline-flex rounded-full bg-[#dce4df] px-3 py-1 text-xs font-semibold text-[#134235]">Periode {references.periodYear}</p>
        ) : null}
        {record.ok ? (
          <p className="mt-1 text-sm text-slate-600">
            Data: <span className="font-medium text-slate-900">{identityValue(publicModule.key, record.row)}</span>
          </p>
        ) : null}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        {!record.ok ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {record.message}
          </div>
        ) : !references.ok ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {references.message ?? "Pilihan data tidak dapat dimuat."}
          </div>
        ) : (
          <>
            {locked.length > 0 ? (
              <div className="mb-5 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
                {locked.map((item) => (
                  <p key={item}>{item}</p>
                ))}
                <p className="mt-1 text-xs text-slate-500">Keluarga dan tahun laporan tidak dapat dipindahkan melalui halaman publik.</p>
              </div>
            ) : null}
            <PublicRecordForm
              moduleKey={publicModule.key}
              recordId={id}
              fields={publicFields(definition, true)}
              periodYear={references.periodYear}
              initialValues={initialValues}
              referenceOptions={references.options}
              cancelHref={listPath}
              expectedUpdatedAt={String(record.row.updated_at ?? "")}
              verification={{ label: publicModule.identityLabel, hint: publicModule.identityHint }}
            />
          </>
        )}
      </div>
    </>
  );
}
