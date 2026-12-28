import type { Metadata } from "next";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { DivisionCards } from "@/components/public/division-cards";
import { publicDivisions, publicModules } from "@/lib/public/modules";

export const metadata: Metadata = {
  title: "BKKBN Kelurahan Way Kandis",
  description: "Sistem Informasi BKKBN Kelurahan Way Kandis",
};

const cardOrder = ["tpk", "acceptors", "families", "kb"] as const;

const cardDescriptions: Partial<Record<(typeof cardOrder)[number], string>> = {
  tpk: "Pencatatan pendampingan kelompok sasaran berdasarkan tim dan periode, meliputi jumlah sasaran, jumlah berisiko stunting, dan jumlah yang mendapat pendampingan.",
};

async function ActivePeriod() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("active_period_year");
  if (error || !data) return null;
  return (
    <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#dce4df] px-3 py-1 text-sm font-semibold text-[#134235]">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_month</span>
      Periode {String(data)}
    </p>
  );
}

export default function Home() {
  const cards = cardOrder.map((key) => {
    const item = publicModules[key];
    return {
      key,
      title: item.cardTitle,
      division: item.division,
      inputHref: key === "kb" ? "/data/kb" : `/data/${key}/baru`,
      viewHref: key === "kb" ? undefined : `/data/${key}`,
      description: cardDescriptions[key],
    };
  });

  return (
    <main className="flex-1 bg-[#f4fbf5]">
      <section className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <DivisionCards
          divisions={publicDivisions}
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
              <Suspense fallback={<div className="mt-4 h-7 w-32 animate-pulse rounded-full bg-[#dce4df]" aria-hidden="true" />}>
                <ActivePeriod />
              </Suspense>
              <div className="mt-6 flex items-start gap-2 rounded-lg bg-[#eff5ef] px-3 py-3 text-xs leading-5 text-[#404945]">
                <span className="material-symbols-outlined text-[18px] text-[#003f5a]" aria-hidden="true">shield</span>
                <p>Halaman pendataan menampilkan data individu, termasuk NIK dan nomor HP.</p>
              </div>
            </div>
          }
        />
      </section>
    </main>
  );
}
