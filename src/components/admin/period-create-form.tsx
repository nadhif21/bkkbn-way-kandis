"use client";

import { useState } from "react";
import { PeriodPanelSkeleton } from "@/components/ui/loading-skeleton";
import { createPeriod } from "@/app/admin/(protected)/pengaturan/periode/actions";
import type { CadreDraft, OfficialDraft, PersonnelCatalog, TeamDraft } from "@/lib/periods/personnel";
import { adaptPosition, areaLabel, normalizeName, parseStructure, periodTerms, roleLabel, teamLabel, type OfficialRole, type Period, type PeriodStructure } from "@/lib/periods/shared";
import { CadreFields, OfficialPicker, TeamFields, emptyTeam, newCadre as blankCadre, reuseCadre } from "./period-personnel";
import {
  ActionMessage,
  Field,
  areaKey,
  areaKeys,
  card,
  normalizeLk,
  normalizeRt,
  periodInput,
  primaryButton,
  secondaryButton,
  smallButton,
  usePeriodAction,
} from "./period-ui";

type Entry<T> = { key: string; checked: boolean; origin: "source" | "reuse" | "new"; value: T };

function teamKey(value: string, structure: PeriodStructure) {
  return normalizeName(structure === "pendamping" ? value : value.replace(/^\s*tim\s+/i, ""));
}

function defaultStructure(catalog: PersonnelCatalog, source: number, year: number): PeriodStructure {
  if (!catalog.structureSupported) return "legacy";
  return year >= 2027 ? "pendamping" : parseStructure(catalog.structures[source]);
}

function initialState(catalog: PersonnelCatalog, source: number, structure: PeriodStructure) {
  const draft = catalog.byYear[source];
  const sameStructure = parseStructure(catalog.structures[source]) === structure;
  return {
    cadres: (draft?.cadres ?? []).map<Entry<CadreDraft>>((value) => ({ key: value.cadre_id!, checked: true, origin: "source", value: reuseCadre(value, structure) })),
    teams: (sameStructure ? draft?.teams ?? [] : []).map<Entry<TeamDraft>>((value) => ({ key: value.team_id!, checked: true, origin: "source", value: { ...value } })),
    ppkbd: draft?.ppkbd
      ? { ...draft.ppkbd, position: adaptPosition(draft.ppkbd.position, "ppkbd", structure) }
      : ({ name: "", position: roleLabel(structure, "ppkbd"), nip: "" } as OfficialDraft),
    plkb: draft?.plkb ? { ...draft.plkb } : ({ name: "", position: "PLKB", nip: "" } as OfficialDraft),
  };
}

const originLabel = { source: "", reuse: "Periode lain", new: "Baru" };

export function PeriodCreateForm({
  periods,
  catalog,
  areas,
  onClose,
  onCreated,
}: {
  periods: Period[];
  catalog: PersonnelCatalog;
  areas: { rt: string; lk: string }[];
  onClose: () => void;
  onCreated: (year: number) => void;
}) {
  const latest = Math.max(...periods.map((period) => period.year));
  const [year, setYear] = useState(String(latest + 1));
  const [source, setSource] = useState(latest);
  const [structure, setStructure] = useState<PeriodStructure>(() => defaultStructure(catalog, latest, latest + 1));
  const [state, setState] = useState(() => initialState(catalog, latest, defaultStructure(catalog, latest, latest + 1)));
  const terms = periodTerms(structure);
  const noun = terms.isNew ? "pendamping" : "tim";
  const [expanded, setExpanded] = useState<string | null>(null);
  const [newCadre, setNewCadre] = useState<CadreDraft | null>(null);
  const [newTeam, setNewTeam] = useState<TeamDraft | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const { pending, result, run } = usePeriodAction();

  const changeSource = (next: number, nextStructure: PeriodStructure = structure) => {
    setSource(next);
    setStructure(nextStructure);
    setState(initialState(catalog, next, nextStructure));
    setNewCadre(null);
    setNewTeam(null);
    setExpanded(null);
    setLocalError(null);
  };

  const updateCadre = (key: string, patch: Partial<Entry<CadreDraft>>) =>
    setState((s) => ({ ...s, cadres: s.cadres.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)) }));
  const updateTeam = (key: string, patch: Partial<Entry<TeamDraft>>) =>
    setState((s) => ({ ...s, teams: s.teams.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)) }));

  const chosenCadres = state.cadres.filter((entry) => entry.checked);
  const chosenTeams = state.teams.filter((entry) => entry.checked);

  const areaHolders = new Map<string, string[]>();
  for (const entry of chosenCadres) {
    for (const key of areaKeys(entry.value.rt, entry.value.lk)) areaHolders.set(key, [...(areaHolders.get(key) ?? []), entry.value.name]);
  }
  const teamHolders = new Map<string, string[]>();
  if (terms.isNew) {
    for (const entry of chosenTeams) {
      for (const key of areaKeys(entry.value.rt, entry.value.lk)) teamHolders.set(key, [...(teamHolders.get(key) ?? []), entry.value.team_number]);
    }
  }
  const teamConflicts = [...teamHolders.entries()].filter(([, names]) => names.length > 1);
  const conflicts = [...areaHolders.entries()].filter(([, names]) => names.length > 1);
  const uncovered = areas.filter((area) => !areaHolders.has(areaKey(area.rt, area.lk)));

  const cadreNames = chosenCadres.map((entry) => normalizeName(entry.value.name));
  const duplicateCadre = cadreNames.find((name, index) => name && cadreNames.indexOf(name) !== index);
  const teamNumbers = chosenTeams.map((entry) => teamKey(entry.value.team_number, structure));
  const duplicateTeam = teamNumbers.find((name, index) => name && teamNumbers.indexOf(name) !== index);

  const listedCadres = new Set(state.cadres.map((entry) => entry.value.cadre_id));
  const listedTeams = new Set(state.teams.map((entry) => entry.value.team_id));
  const reusableCadres = catalog.cadres.filter((item) => !listedCadres.has(item.cadre_id));
  const reusableTeams = catalog.teams.filter((item) => !listedTeams.has(item.team_id) && item.structure === structure);

  function addNewCadre() {
    if (!newCadre?.name.trim()) return setLocalError("Nama kader wajib diisi.");
    const name = normalizeName(newCadre.name);
    const listed = state.cadres.find((entry) => normalizeName(entry.value.name) === name);
    if (listed) return setLocalError(`${listed.value.name} sudah ada di daftar. Centang kader tersebut.`);
    const existing = catalog.cadres.find((item) => normalizeName(item.name) === name);
    const entry: Entry<CadreDraft> = existing
      ? { key: existing.cadre_id, checked: true, origin: "reuse", value: { ...newCadre, cadre_id: existing.cadre_id } }
      : { key: crypto.randomUUID(), checked: true, origin: "new", value: { ...newCadre } };
    setState((s) => ({ ...s, cadres: [...s.cadres, entry] }));
    setNewCadre(null);
    setLocalError(null);
  }

  function addNewTeam() {
    if (!newTeam?.team_number.trim()) return setLocalError(terms.isNew ? "Nama pendamping KRS wajib diisi." : "Nomor tim wajib diisi.");
    const number = teamKey(newTeam.team_number, structure);
    const listed = state.teams.find((entry) => teamKey(entry.value.team_number, structure) === number);
    if (listed) return setLocalError(`${teamLabel(structure, listed.value.team_number)} sudah ada di daftar. Centang ${noun} tersebut.`);
    const existing = catalog.teams.find((item) => item.structure === structure && teamKey(item.team_number, structure) === number);
    const entry: Entry<TeamDraft> = existing
      ? { key: existing.team_id, checked: true, origin: "reuse", value: { ...newTeam, team_id: existing.team_id } }
      : { key: crypto.randomUUID(), checked: true, origin: "new", value: { ...newTeam } };
    setState((s) => ({ ...s, teams: [...s.teams, entry] }));
    setNewTeam(null);
    setLocalError(null);
  }

  const yearNumber = Number(year);
  const yearError = !/^\d{4}$/.test(year) || yearNumber < 1900 || yearNumber > 2200
    ? "Masukkan tahun yang valid."
    : periods.some((period) => period.year === yearNumber)
      ? `Periode ${year} sudah ada.`
      : null;
  const blank = chosenCadres.some((entry) => !entry.value.name.trim()) || chosenTeams.some((entry) => !entry.value.team_number.trim());
  const blocked = Boolean(yearError || conflicts.length || teamConflicts.length || duplicateCadre || duplicateTeam || blank);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (blocked) return;
    window.scrollTo({ top: 0 });
    run(
      () =>
        createPeriod(yearNumber, source, {
          structure,
          cadres: chosenCadres.map((entry) => entry.value),
          teams: chosenTeams.map((entry) => entry.value),
          ppkbd: state.ppkbd.name.trim() ? state.ppkbd : null,
          plkb: state.plkb.name.trim() ? state.plkb : null,
        }),
      () => onCreated(yearNumber),
      false,
    );
  }

  if (pending) {
    return <PeriodPanelSkeleton message={`Membuat periode ${year} dan menyalin Data Kerja ${terms.cadreGroup}...`} />;
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-semibold">Buat periode baru</h2>
        <p className="text-sm text-muted-foreground">
          Data Kerja {terms.cadreGroup} disalin dari periode sumber. Kesertaan KB, {terms.assistanceTitle}, dan Akseptor dimulai dari kosong.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tahun periode baru">
            <input className={periodInput} value={year} onChange={(e) => setYear(e.target.value.trim())} inputMode="numeric" maxLength={4} required />
          </Field>
          <Field label="Salin dari periode">
            <select className={periodInput} value={source} onChange={(e) => changeSource(Number(e.target.value))}>
              {periods.map((period) => <option key={period.year} value={period.year}>{period.year}</option>)}
            </select>
          </Field>
          {catalog.structureSupported ? (
            <Field label="Struktur kepengurusan" className="sm:col-span-2">
              <select className={periodInput} value={structure} onChange={(e) => changeSource(source, parseStructure(e.target.value))}>
                <option value="pendamping">Kader Pendamping Keluarga (Ketua Tam, KB dan Dalduk, Pendampingan KRS)</option>
                <option value="legacy">Struktur lama (PPKBD, SUB PPKBD, Tim TPK)</option>
              </select>
            </Field>
          ) : null}
        </div>
        {yearError ? <p className="text-sm text-destructive">{yearError}</p> : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {(["ppkbd", "plkb"] as OfficialRole[]).map((role) => (
          <section key={role} className={`${card} space-y-3`}>
            <h3 className="font-semibold">{roleLabel(structure, role)}</h3>
            <OfficialPicker role={role} value={state[role]} onChange={(value) => setState((s) => ({ ...s, [role]: value }))} catalog={catalog} structure={structure} />
          </section>
        ))}
      </div>

      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">{terms.cadre}</h3>
            <p className="text-sm text-muted-foreground">{chosenCadres.length} dari {state.cadres.length} kader dipilih.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={() => setState((s) => ({ ...s, cadres: s.cadres.map((e) => ({ ...e, checked: true })) }))}>Pilih semua</button>
            <button type="button" className={secondaryButton} onClick={() => setState((s) => ({ ...s, cadres: s.cadres.map((e) => ({ ...e, checked: false })) }))}>Kosongkan</button>
            <button type="button" className={primaryButton} onClick={() => setNewCadre(blankCadre(structure))}>Kader baru</button>
          </div>
        </div>
        {reusableCadres.length > 0 ? (
          <Field label="Tambahkan kader dari periode lain">
            <select
              className={periodInput}
              value=""
              onChange={(event) => {
                const found = reusableCadres.find((item) => item.cadre_id === event.target.value);
                if (!found) return;
                setState((s) => ({ ...s, cadres: [...s.cadres, { key: found.cadre_id, checked: true, origin: "reuse", value: reuseCadre(found, structure) }] }));
              }}
            >
              <option value="">Pilih kader...</option>
              {reusableCadres.map((item) => (
                <option key={item.cadre_id} value={item.cadre_id}>{item.name}{item.lastYear ? ` (terakhir ${item.lastYear})` : ""}</option>
              ))}
            </select>
          </Field>
        ) : null}
        {newCadre ? (
          <div className="space-y-3 rounded-xl border border-[#c0c8c3] bg-[#f4fbf5] p-4">
            <CadreFields value={newCadre} onChange={setNewCadre} multiRt={catalog.structureSupported} />
            <div className="flex gap-2">
              <button type="button" className={primaryButton} onClick={addNewCadre}>Masukkan ke daftar</button>
              <button type="button" className={secondaryButton} onClick={() => { setNewCadre(null); setLocalError(null); }}>Batal</button>
            </div>
          </div>
        ) : null}
        {localError ? <p role="alert" className="text-sm text-destructive">{localError}</p> : null}
        <ul className="divide-y divide-border rounded-lg border border-border">
          {state.cadres.map((entry) => {
            const conflict = entry.checked && areaKeys(entry.value.rt, entry.value.lk).some((key) => (areaHolders.get(key)?.length ?? 0) > 1);
            return (
              <li key={entry.key} className={`p-3 ${conflict ? "bg-destructive/5" : entry.checked ? "" : "bg-muted/40 opacity-70"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-w-48 flex-1 items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className="size-4 accent-[#134235]" checked={entry.checked} onChange={(e) => updateCadre(entry.key, { checked: e.target.checked })} />
                    {entry.value.name || "(tanpa nama)"}
                    {originLabel[entry.origin] ? <span className="rounded-full bg-[#dce4df] px-2 py-0.5 text-[11px] text-[#134235]">{originLabel[entry.origin]}</span> : null}
                  </label>
                  {entry.checked ? (
                    <>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">RT
                        <input aria-label={`RT ${entry.value.name}`} className={`${periodInput} ${catalog.structureSupported ? "max-w-28" : "max-w-20"}`} placeholder="RT" value={entry.value.rt} maxLength={catalog.structureSupported ? 100 : 20} onChange={(e) => updateCadre(entry.key, { value: { ...entry.value, rt: e.target.value } })} />
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">LK
                        <input aria-label={`LK ${entry.value.name}`} className={`${periodInput} max-w-20`} placeholder="LK" value={entry.value.lk} maxLength={150} onChange={(e) => updateCadre(entry.key, { value: { ...entry.value, lk: e.target.value } })} />
                      </span>
                      <button type="button" className={smallButton} onClick={() => setExpanded(expanded === entry.key ? null : entry.key)}>
                        {expanded === entry.key ? "Tutup" : "Detail"}
                      </button>
                    </>
                  ) : null}
                  {entry.origin !== "source" ? (
                    <button type="button" className={`${smallButton} text-destructive`} onClick={() => setState((s) => ({ ...s, cadres: s.cadres.filter((e) => e.key !== entry.key) }))}>Hapus</button>
                  ) : null}
                </div>
                {expanded === entry.key && entry.checked ? (
                  <div className="mt-3">
                    <CadreFields value={entry.value} onChange={(value) => updateCadre(entry.key, { value })} multiRt={catalog.structureSupported} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {conflicts.map(([key, names]) => {
          const [rt, lk] = key.split("|");
          return <p key={key} role="alert" className="text-sm text-destructive">{areaLabel(rt, lk)} dipilih oleh {names.join(" dan ")}.</p>;
        })}
        {duplicateCadre ? <p role="alert" className="text-sm text-destructive">Nama kader {duplicateCadre} tercantum lebih dari satu kali.</p> : null}
        {uncovered.length > 0 ? (
          <p className="rounded-lg bg-[#fff3ee] px-3 py-2 text-sm text-[#7a3a26]">
            Wilayah tanpa kader: {uncovered.map((area) => areaLabel(normalizeRt(area.rt), normalizeLk(area.lk))).join(", ")}.
          </p>
        ) : null}
      </section>

      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">{terms.team}</h3>
            <p className="text-sm text-muted-foreground">{chosenTeams.length} dari {state.teams.length} {noun} dipilih.</p>
          </div>
          <button type="button" className={primaryButton} onClick={() => setNewTeam({ ...emptyTeam })}>{terms.isNew ? "Pendamping baru" : "Tim baru"}</button>
        </div>
        {reusableTeams.length > 0 ? (
          <Field label={`Tambahkan ${noun} dari periode lain`}>
            <select
              className={periodInput}
              value=""
              onChange={(event) => {
                const found = reusableTeams.find((item) => item.team_id === event.target.value);
                if (!found) return;
                setState((s) => ({ ...s, teams: [...s.teams, { key: found.team_id, checked: true, origin: "reuse", value: { team_id: found.team_id, team_number: found.team_number, description: found.description, rt: found.rt, lk: found.lk } }] }));
              }}
            >
              <option value="">Pilih {noun}...</option>
              {reusableTeams.map((item) => (
                <option key={item.team_id} value={item.team_id}>{teamLabel(structure, item.team_number)}{item.lastYear ? ` (terakhir ${item.lastYear})` : ""}</option>
              ))}
            </select>
          </Field>
        ) : null}
        {newTeam ? (
          <div className="space-y-3 rounded-xl border border-[#c0c8c3] bg-[#f4fbf5] p-4">
            <TeamFields value={newTeam} onChange={setNewTeam} structure={structure} />
            <div className="flex gap-2">
              <button type="button" className={primaryButton} onClick={addNewTeam}>Masukkan ke daftar</button>
              <button type="button" className={secondaryButton} onClick={() => { setNewTeam(null); setLocalError(null); }}>Batal</button>
            </div>
            {localError ? <p role="alert" className="text-sm text-destructive">{localError}</p> : null}
          </div>
        ) : null}
        <div className={terms.isNew ? "grid gap-2 lg:grid-cols-2" : "grid gap-2 sm:grid-cols-2 lg:grid-cols-3"}>
          {state.teams.map((entry) => (
            <div key={entry.key} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 ${entry.checked ? "" : "bg-muted/40 opacity-70"}`}>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-[#134235]" checked={entry.checked} onChange={(e) => updateTeam(entry.key, { checked: e.target.checked })} />
                {terms.isNew ? entry.value.team_number : `Tim ${entry.value.team_number.replace(/^tim\s+/i, "")}`}
                {originLabel[entry.origin] ? <span className="rounded-full bg-[#dce4df] px-2 py-0.5 text-[11px] text-[#134235]">{originLabel[entry.origin]}</span> : null}
              </label>
              {terms.isNew && entry.checked ? (
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">RT
                    <input aria-label={`RT ${entry.value.team_number}`} className={`${periodInput} max-w-28`} placeholder="RT" value={entry.value.rt} maxLength={100} onChange={(e) => updateTeam(entry.key, { value: { ...entry.value, rt: e.target.value } })} />
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">LK
                    <input aria-label={`LK ${entry.value.team_number}`} className={`${periodInput} max-w-20`} placeholder="LK" value={entry.value.lk} maxLength={150} onChange={(e) => updateTeam(entry.key, { value: { ...entry.value, lk: e.target.value } })} />
                  </span>
                </span>
              ) : null}
              {entry.origin !== "source" ? (
                <button type="button" className={`${smallButton} text-destructive`} onClick={() => setState((s) => ({ ...s, teams: s.teams.filter((e) => e.key !== entry.key) }))}>Hapus</button>
              ) : null}
            </div>
          ))}
        </div>
        {teamConflicts.map(([key, names]) => {
          const [rt, lk] = key.split("|");
          return <p key={key} role="alert" className="text-sm text-destructive">{areaLabel(rt, lk)} dipilih oleh {names.join(" dan ")}.</p>;
        })}
        {duplicateTeam ? <p role="alert" className="text-sm text-destructive">{terms.teamShort} {duplicateTeam} tercantum lebih dari satu kali.</p> : null}
      </section>

      <ActionMessage result={result} />
      {blank ? <p className="text-sm text-destructive">Lengkapi nama kader dan {terms.isNew ? "nama pendamping KRS" : "nomor tim"} yang dipilih.</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={pending || blocked}>
          {pending ? "Membuat periode..." : `Buat periode ${year}`}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose} disabled={pending}>Batal</button>
      </div>
    </form>
  );
}
