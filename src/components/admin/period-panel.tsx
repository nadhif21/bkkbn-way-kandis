"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PeriodPanelSkeleton } from "@/components/ui/loading-skeleton";
import { LoadingRegion } from "@/components/ui/loading-state";
import { activatePeriod, deletePeriod } from "@/app/admin/(protected)/pengaturan/periode/actions";
import type { PersonnelCatalog } from "@/lib/periods/personnel";
import { periodTerms, type Period } from "@/lib/periods/shared";
import { PeriodCreateForm } from "./period-create-form";
import { AreaManager, CadreManager, OfficialManager, TeamManager, type AreaRow } from "./period-personnel";
import { ActionMessage, ConfirmButton, Field, card, periodInput, primaryButton, secondaryButton, usePeriodAction } from "./period-ui";

function DeletePeriodConfirm({ year, structure, onCancel, onConfirm }: { year: number; structure: Period["structure"]; onCancel: () => void; onConfirm: () => void }) {
  const terms = periodTerms(structure);
  const [typed, setTyped] = useState("");
  return (
    <form
      className="w-full space-y-3 rounded-lg border border-destructive/40 bg-white p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim() === String(year)) onConfirm();
      }}
    >
      <p className="text-sm font-semibold text-destructive">Hapus periode {year}?</p>
      <p className="text-sm text-muted-foreground">
        Data Kesertaan KB, {terms.assistanceTitle}, Akseptor, dan penugasan personel periode {year} akan dihapus permanen.
        Data Kerja {terms.cadreGroup} tetap disimpan. Keluarga yang hanya ada di periode ini akan dipindahkan ke periode aktif.
      </p>
      <Field label={`Ketik ${year} untuk mengonfirmasi`} className="max-w-48">
        <input className={periodInput} value={typed} onChange={(event) => setTyped(event.target.value)} inputMode="numeric" autoComplete="off" autoFocus />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={typed.trim() !== String(year)}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          Hapus periode
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>Batal</button>
      </div>
    </form>
  );
}

export function PeriodPanel({
  periods,
  selected,
  catalog,
  areas,
  areaPairs,
  unassigned,
}: {
  periods: Period[];
  selected: Period;
  catalog: PersonnelCatalog;
  areas: AreaRow[];
  areaPairs: { rt: string; lk: string }[];
  unassigned: number;
}) {
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const { pending, result, run } = usePeriodAction();
  const router = useRouter();
  const [opening, startOpening] = useTransition();

  if (opening) {
    return <PeriodPanelSkeleton message="Periode berhasil dibuat. Memuat data periode..." />;
  }

  if (creating) {
    return (
      <PeriodCreateForm
        periods={periods}
        catalog={catalog}
        areas={areaPairs}
        onClose={() => setCreating(false)}
        onCreated={(year) => {
          setCreating(false);
          startOpening(() => router.push(`/admin/pengaturan/periode?tahun=${year}`));
        }}
      />
    );
  }

  const props = { year: selected.year, catalog };

  return (
    <div className="space-y-5">
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Daftar periode</h2>
            <p className="text-sm text-muted-foreground">Halaman publik hanya menampilkan periode yang aktif.</p>
          </div>
          <button type="button" className={primaryButton} onClick={() => setCreating(true)}>Buat periode baru</button>
        </div>
        <ActionMessage result={result} />
        <ul className="divide-y divide-border rounded-lg border border-border">
          {periods.map((period) => {
            const draft = catalog.byYear[period.year];
            const current = period.year === selected.year;
            const terms = periodTerms(period.structure);
            return (
              <li key={period.year} className={`flex flex-wrap items-center justify-between gap-3 p-3 ${current ? "bg-[#eff5ef]" : ""}`}>
                <Link href={`/admin/pengaturan/periode?tahun=${period.year}`} className="min-w-56 flex-1" aria-current={current ? "true" : undefined}>
                  <span className="flex items-center gap-2">
                    <span className="text-lg font-semibold text-[#134235]">{period.year}</span>
                    {period.is_active ? <span className="rounded-full bg-[#134235] px-2 py-0.5 text-xs font-medium text-white">Aktif</span> : null}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {draft?.cadres.length ?? 0} {terms.isNew ? "kader KB dan Dalduk" : "kader"} · {draft?.teams.length ?? 0} {terms.isNew ? "pendamping KRS" : "tim TPK"}
                    {draft?.ppkbd ? ` · ${terms.leader} ${draft.ppkbd.name}` : ""}
                    {draft?.plkb ? ` · PLKB ${draft.plkb.name}` : ""}
                  </span>
                </Link>
                {!period.is_active && deleting !== period.year ? (
                  <div className="flex flex-wrap gap-2">
                    <ConfirmButton
                      label="Jadikan aktif"
                      message={`Aktifkan periode ${period.year}? Halaman publik akan menampilkan periode ini.`}
                      pending={pending}
                      onConfirm={() => run(() => activatePeriod(period.year))}
                    />
                    <button
                      type="button"
                      className={`${secondaryButton} text-destructive`}
                      disabled={pending}
                      aria-label={`Hapus periode ${period.year}`}
                      onClick={() => setDeleting(period.year)}
                    >
                      Hapus
                    </button>
                  </div>
                ) : null}
                {!period.is_active && deleting === period.year ? (
                  <DeletePeriodConfirm
                    year={period.year}
                    structure={period.structure}
                    onCancel={() => setDeleting(null)}
                    onConfirm={() => {
                      setDeleting(null);
                      run(() => deletePeriod(period.year), () => {
                        if (current) router.replace("/admin/pengaturan/periode", { scroll: false });
                      });
                    }}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <LoadingRegion variant="period" busy={pending}>
      <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Personel periode {selected.year}</h2>
        <Link href={`/admin/pengaturan/tanda-tangan?tahun=${selected.year}`} className="text-sm font-medium text-[#003f5a] hover:underline">
          Atur tanda tangan {selected.year}
        </Link>
      </div>
      <div key={selected.year} className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-2">
          <OfficialManager {...props} role="ppkbd" />
          <OfficialManager {...props} role="plkb" />
        </div>
        <CadreManager {...props} />
        <TeamManager {...props} />
        <AreaManager areas={areas} unassigned={unassigned} />
      </div>
      </div>
      </LoadingRegion>
    </div>
  );
}
