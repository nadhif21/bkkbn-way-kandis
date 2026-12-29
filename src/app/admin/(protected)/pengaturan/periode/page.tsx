import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorNotice } from "@/components/admin/notice";
import { PeriodPanel } from "@/components/admin/period-panel";
import { PeriodPanelSkeleton } from "@/components/ui/loading-skeleton";
import { requireAdministrator } from "@/lib/auth/administrator";
import { loadPeriodContext, loadPeriods, resolvePeriod } from "@/lib/periods/data";
import { loadPersonnelCatalog } from "@/lib/periods/personnel";
import { PERIOD_MIGRATION, areaLabel, isNewStructure } from "@/lib/periods/shared";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Manajemen Periode | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function PeriodPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Manajemen Periode</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Kelola tahun aktif serta kepengurusan dan kader untuk setiap periode. Perubahan pada satu periode tidak mengubah periode lain.
        </p>
      </div>
      <Suspense fallback={<PeriodPanelSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireAdministrator();
  const params = await searchParams;
  const supabase = await createClient();
  const list = await loadPeriods(supabase);
  if (!list) {
    return <ErrorNotice message={`Manajemen periode belum tersedia. Jalankan migration ${PERIOD_MIGRATION} di Supabase.`} />;
  }
  const selected = resolvePeriod(list, params.tahun);
  const [catalog, context, summary] = await Promise.all([
    loadPersonnelCatalog(supabase),
    loadPeriodContext(supabase, selected.year),
    supabase.rpc("admin_period_area_summary", { p_year: selected.year }),
  ]);
  const counts = new Map(
    ((summary.data ?? []) as { area_id: string | null; families: number }[]).map((row) => [row.area_id ?? "", Number(row.families)]),
  );

  return (
    <PeriodPanel
      periods={list.periods}
      selected={selected}
      catalog={catalog}
      areas={context.areas.map((area) => ({
        id: area.id,
        label: areaLabel(area.rt_number, area.environment),
        cadre: context.cadreByArea.get(area.id)?.name ?? null,
        ...(isNewStructure(context.structure)
          ? { assistant: context.teams.find((team) => team.area_ids?.includes(area.id))?.team_number ?? null }
          : {}),
        families: counts.get(area.id) ?? 0,
      }))}
      areaPairs={context.areas.map((area) => ({ rt: area.rt_number, lk: area.environment }))}
      unassigned={counts.get("") ?? 0}
    />
  );
}
