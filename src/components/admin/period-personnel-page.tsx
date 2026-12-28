import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LoadingRegion } from "@/components/ui/loading-state";
import { loadPersonnelCatalog } from "@/lib/periods/personnel";
import type { Period } from "@/lib/periods/shared";
import { PeriodFilterBar } from "./period-filter";
import { CadreManager, TeamManager } from "./period-personnel";

export async function PeriodPersonnelPage({
  supabase,
  kind,
  path,
  periods,
  period,
}: {
  supabase: SupabaseClient;
  kind: "cadre" | "team";
  path: string;
  periods: Period[];
  period: Period;
}) {
  const catalog = await loadPersonnelCatalog(supabase);
  const props = { year: period.year, catalog };
  return (
    <section>
      <PeriodFilterBar action={path} periods={periods} period={period}>
        <Link href={`/admin/pengaturan/periode?tahun=${period.year}`} className="text-sm font-medium text-[#003f5a] hover:underline">
          Buka Manajemen Periode
        </Link>
      </PeriodFilterBar>
      <LoadingRegion variant={kind}>
        {kind === "cadre" ? <CadreManager key={period.year} {...props} /> : <TeamManager key={period.year} {...props} />}
      </LoadingRegion>
    </section>
  );
}
