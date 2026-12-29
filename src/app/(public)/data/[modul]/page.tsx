import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicRecordList } from "@/components/public/public-record-list";
import type { ListSearchParams } from "@/components/admin/module-list";
import { getPublicModule, publicModuleFor } from "@/lib/public/modules";
import { loadActivePeriod } from "@/lib/public/data";
import { PageSkeleton } from "@/components/ui/loading-skeleton";

export async function generateMetadata({ params }: { params: Promise<{ modul: string }> }): Promise<Metadata> {
  const { modul } = await params;
  const titles: Record<string, string> = {
    tpk: "Pendampingan Kelompok Sasaran",
    acceptors: "Data Akseptor KB",
    families: "Data Kerja",
    kb: "Input KESERTAAN KB/BULAN",
  };
  const publicModule = getPublicModule(modul);
  return {
    title: publicModule ? `${titles[publicModule.key]} | BKKBN Way Kandis` : "Data | BKKBN Way Kandis",
    robots: { index: false, follow: false },
  };
}

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ modul: string }>;
  searchParams: Promise<ListSearchParams>;
}) {
  return (
    <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <Suspense fallback={<PageSkeleton />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ modul: string }>;
  searchParams: Promise<ListSearchParams>;
}) {
  const { modul } = await params;
  const base = getPublicModule(modul);
  if (!base) notFound();
  const publicModule = publicModuleFor(base, (await loadActivePeriod())?.structure);
  return (
    <>
      <div className="mb-6">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          Kembali ke beranda
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-[32px] sm:leading-10">{publicModule.cardTitle}</h1>
        <p className="mt-1 text-sm text-slate-600">{publicModule.definition.description}</p>
      </div>
      <PublicRecordList publicModule={base} searchParams={await searchParams} />
    </>
  );
}
