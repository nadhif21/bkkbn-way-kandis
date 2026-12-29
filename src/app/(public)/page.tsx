import type { Metadata } from "next";
import { Suspense } from "react";
import { loadActivePeriod } from "@/lib/public/data";
import { isNewStructure } from "@/lib/periods/shared";
import { DivisionCards } from "@/components/public/division-cards";
import { publicDivisionsFor, publicModuleFor, publicModules } from "@/lib/public/modules";

export const metadata: Metadata = {
  title: "BKKBN Kelurahan Way Kandis",
  description: "Sistem Informasi BKKBN Kelurahan Way Kandis",
};

const cardOrder = ["tpk", "acceptors", "families", "kb"] as const;

const cardDescriptions: Partial<Record<(typeof cardOrder)[number], string>> = {
  tpk: "Pencatatan pendampingan kelompok sasaran berdasarkan tim dan periode, meliputi jumlah sasaran, jumlah berisiko stunting, dan jumlah yang mendapat pendampingan.",
};

function ActivePeriod({ year }: { year: number | undefined }) {
  if (!year) return null;
  return (
    <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#dce4df] px-3 py-1 text-sm font-semibold text-[#134235]">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_month</span>
      Periode {year}
    </p>
  );
}

export default function Home() {
  return (
    <main className="flex-1 bg-[#f4fbf5]">
      <section className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Suspense fallback={<HomeSkeleton />}>
          <HomeContent />
        </Suspense>
      </section>
    </main>
  );
}

function HomeSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label="Memuat beranda">
      <div className="h-[420px] animate-pulse rounded-xl bg-[#e9f0e9] lg:col-span-5" />
      <div className="h-[420px] animate-pulse rounded-xl bg-[#e9f0e9] lg:col-span-7" />
    </div>
  );
}

async function HomeContent() {
  const active = await loadActivePeriod();
  const structure = active?.structure;
  const cards = cardOrder.map((key) => {
    const item = publicModuleFor(publicModules[key], structure);
    return {
      key,
      title: item.cardTitle,
      division: item.division,
      inputHref: key === "kb" ? "/data/kb" : `/data/${key}/baru`,
      viewHref: key === "kb" ? undefined : `/data/${key}`,
      description: key === "tpk" && isNewStructure(structure)
        ? "Pencatatan pendampingan kelompok sasaran oleh Pendamping KRS, meliputi jumlah sasaran, jumlah berisiko stunting, dan jumlah yang mendapat pendampingan."
        : cardDescriptions[key],
    };
  });

  return (
        <DivisionCards
          divisions={publicDivisionsFor(structure)}
          cards={cards}
          welcome={
            <div className="rounded-xl border border-[#c0c8c3] bg-white p-6 sm:p-8">
              <div className="flex size-16 items-center justify-center rounded-full bg-[#eff5ef] text-[#134235]">
                <span className="material-symbols-outlined text-[36px]" aria-hidden="true">family_restroom</span>
              </div>
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.4px] text-[#97472e]">Kelurahan Way Kandis, Kota Bandar Lampung</p>
              <h1 className="mt-2 font-heading text-[28px] leading-9 font-bold tracking-[-0.25px] text-[#161d19] sm:text-[40px] sm:leading-[48px] sm:tracking-[-0.5px]">
                Selamat Datang
              </h1>
              <p className="mt-3 text-base leading-6 text-[#404945]">
                Sistem Informasi BKKBN Kelurahan Way Kandis untuk pendataan keluarga, pasangan usia subur, dan kesertaan KB bulanan.
              </p>
              <ActivePeriod year={active?.year} />
              <div className="mt-6 flex items-start gap-2 rounded-lg bg-[#eff5ef] px-3 py-3 text-xs leading-5 text-[#404945]">
                <span className="material-symbols-outlined text-[18px] text-[#003f5a]" aria-hidden="true">shield</span>
                <p>Halaman pendataan menampilkan data individu, termasuk NIK dan nomor HP.</p>
              </div>
            </div>
          }
        />
  );
}
