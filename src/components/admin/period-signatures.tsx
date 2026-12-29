"use client";

import { useRef } from "react";
import { saveSignature, type PersonnelKind } from "@/app/admin/(protected)/pengaturan/periode/actions";
import { periodTerms, type PeriodStructure } from "@/lib/periods/shared";
import { ActionMessage, ConfirmButton, card, secondaryButton, usePeriodAction } from "./period-ui";

export type SignatureRow = {
  kind: PersonnelKind;
  id: string;
  name: string;
  label: string;
  url: string | null;
  hasSignature: boolean;
};

function SignatureCard({ year, row }: { year: number; row: SignatureRow }) {
  const input = useRef<HTMLInputElement>(null);
  const { pending, result, run } = usePeriodAction();
  return (
    <article className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{row.label}</p>
        <p className="font-semibold">{row.name}</p>
      </div>
      <div className="flex h-28 items-center justify-center rounded-lg border border-border bg-white p-2" aria-busy={pending}>
        {pending ? (
          <div className="h-full w-full animate-pulse rounded-md bg-slate-200" role="status">
            <span className="sr-only">Memproses tanda tangan...</span>
          </div>
        ) : row.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.url} alt={`Tanda tangan ${row.name}`} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-muted-foreground">{row.hasSignature ? "Gambar tidak dapat dimuat" : "Belum ada tanda tangan"}</span>
        )}
      </div>
      <ActionMessage result={result} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            aria-label={`Unggah tanda tangan ${row.name}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const data = new FormData();
              data.set("file", file);
              run(() => saveSignature(year, row.kind, row.id, data));
            }}
          />
          <button type="button" className={secondaryButton} disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "Memproses..." : row.hasSignature ? "Ganti" : "Unggah"}
          </button>
          {row.hasSignature ? (
            <ConfirmButton
              danger
              pending={pending}
              label="Hapus"
              message={`Hapus tanda tangan ini dari periode ${year}?`}
              onConfirm={() => run(() => saveSignature(year, row.kind, row.id, null))}
            />
          ) : null}
        </div>
    </article>
  );
}

export function PeriodSignatures({ year, structure, officials, cadres }: { year: number; structure?: PeriodStructure; officials: SignatureRow[]; cadres: SignatureRow[] }) {
  const terms = periodTerms(structure);
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{terms.leader} dan PLKB</h2>
        {officials.length === 0 ? (
          <p className="text-sm text-muted-foreground">{terms.leader} dan PLKB belum ditetapkan pada periode ini.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {officials.map((row) => <SignatureCard key={row.kind} year={year} row={row} />)}
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{terms.cadreTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cadres.map((row) => <SignatureCard key={row.id} year={year} row={row} />)}
        </div>
      </section>
    </div>
  );
}
