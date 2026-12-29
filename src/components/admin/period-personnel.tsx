"use client";

import { useState } from "react";
import { addArea, removePersonnel, savePersonnel } from "@/app/admin/(protected)/pengaturan/periode/actions";
import type { CadreDraft, OfficialDraft, PersonnelCatalog, TeamDraft } from "@/lib/periods/personnel";
import { adaptCadreType, adaptPosition, areaLabel, normalizeName, parseStructure, periodTerms, roleLabel, teamLabel, type OfficialRole, type PeriodStructure } from "@/lib/periods/shared";
import { HighlightText } from "@/components/ui/highlight-text";
import {
  ActionMessage,
  ConfirmButton,
  Field,
  sharesArea,
  card,
  periodInput,
  primaryButton,
  secondaryButton,
  smallButton,
  usePeriodAction,
} from "./period-ui";

export const emptyCadre: CadreDraft = { name: "", phone: "", address: "", cadre_type: "Sub PPKBD", rt: "", lk: "" };
export const emptyTeam: TeamDraft = { team_number: "", description: "", rt: "", lk: "" };

export function newCadre(structure: unknown): CadreDraft {
  return { ...emptyCadre, cadre_type: periodTerms(structure).cadreField };
}

export function reuseCadre(item: CadreDraft, structure: unknown): CadreDraft {
  return { ...item, cadre_type: adaptCadreType(item.cadre_type, structure) };
}

export function CadreFields({ value, onChange, multiRt = false }: { value: CadreDraft; onChange: (value: CadreDraft) => void; multiRt?: boolean }) {
  const set = (key: keyof CadreDraft) => (event: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: event.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Field label="Nama kader" className="lg:col-span-2">
        <input className={periodInput} value={value.name} onChange={set("name")} maxLength={150} required />
      </Field>
      <Field label="RT">
        <input className={periodInput} value={value.rt} onChange={set("rt")} maxLength={multiRt ? 100 : 20} placeholder={multiRt ? "01/02" : "01"} />
      </Field>
      <Field label="LK">
        <input className={periodInput} value={value.lk} onChange={set("lk")} maxLength={150} placeholder="I" />
      </Field>
      <Field label="Nomor telepon">
        <input className={periodInput} value={value.phone} onChange={set("phone")} maxLength={30} inputMode="tel" />
      </Field>
      <Field label="Jenis kader">
        <input className={periodInput} value={value.cadre_type} onChange={set("cadre_type")} maxLength={100} />
      </Field>
      <Field label="Alamat" className="sm:col-span-2 lg:col-span-6">
        <input className={periodInput} value={value.address} onChange={set("address")} maxLength={500} />
      </Field>
    </div>
  );
}

export function TeamFields({ value, onChange, structure }: { value: TeamDraft; onChange: (value: TeamDraft) => void; structure?: PeriodStructure }) {
  if (periodTerms(structure).isNew) {
    const set = (key: keyof TeamDraft) => (event: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: event.target.value });
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Nama pendamping KRS" className="lg:col-span-2">
          <input className={periodInput} value={value.team_number} onChange={set("team_number")} maxLength={150} required />
        </Field>
        <Field label="RT">
          <input className={periodInput} value={value.rt} onChange={set("rt")} maxLength={100} placeholder="01/02" />
        </Field>
        <Field label="LK">
          <input className={periodInput} value={value.lk} onChange={set("lk")} maxLength={150} placeholder="I" />
        </Field>
        <Field label="Keterangan" className="sm:col-span-2">
          <input className={periodInput} value={value.description} onChange={set("description")} maxLength={500} />
        </Field>
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
      <Field label="Nomor tim">
        <input className={periodInput} value={value.team_number} onChange={(e) => onChange({ ...value, team_number: e.target.value })} maxLength={50} required placeholder="1" />
      </Field>
      <Field label="Deskripsi">
        <input className={periodInput} value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })} maxLength={500} />
      </Field>
    </div>
  );
}

export function OfficialFields({ value, onChange }: { value: OfficialDraft; onChange: (value: OfficialDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nama" className="sm:col-span-2">
        <input className={periodInput} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} maxLength={150} required />
      </Field>
      <Field label="Jabatan">
        <input className={periodInput} value={value.position} onChange={(e) => onChange({ ...value, position: e.target.value })} maxLength={150} />
      </Field>
      <Field label="NIP">
        <input className={periodInput} value={value.nip} onChange={(e) => onChange({ ...value, nip: e.target.value })} maxLength={40} inputMode="numeric" />
      </Field>
    </div>
  );
}

type ManagerProps = { year: number; catalog: PersonnelCatalog };

export function CadreManager({ year, catalog }: ManagerProps) {
  const cadres = catalog.byYear[year]?.cadres ?? [];
  const structure = parseStructure(catalog.structures[year]);
  const terms = periodTerms(structure);
  const [editing, setEditing] = useState<CadreDraft | null>(null);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const { pending, result, run } = usePeriodAction();
  const present = new Set(cadres.map((item) => item.cadre_id));
  const reusable = catalog.cadres.filter((item) => !present.has(item.cadre_id));
  const shown = cadres.filter((item) =>
    normalizeName(`${item.name} ${areaLabel(item.rt, item.lk)} ${item.phone}`).includes(normalizeName(search)),
  );
  const match = adding && editing && !editing.cadre_id ? reusable.find((item) => normalizeName(item.name) === normalizeName(editing.name)) : undefined;
  const holder = editing ? cadres.find((item) => item.cadre_id !== editing.cadre_id && sharesArea(item, editing)) : undefined;

  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{terms.cadre} {year}</h2>
          <p className="text-sm text-muted-foreground">{cadres.length} kader bertugas pada periode ini.</p>
        </div>
        <button type="button" className={primaryButton} onClick={() => { setAdding(true); setEditing(newCadre(structure)); }}>
          Tambah kader
        </button>
      </div>
      <ActionMessage result={result} />
      {editing ? (
        <form
          className="space-y-3 rounded-xl border border-[#c0c8c3] bg-[#f4fbf5] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => savePersonnel(year, "cadre", editing), () => setEditing(null));
          }}
        >
          <h3 className="font-semibold">{adding ? "Tambah kader" : `Ubah ${editing.name}`}</h3>
          {adding && reusable.length > 0 ? (
            <Field label="Gunakan kader dari periode lain">
              <select
                className={periodInput}
                value={editing.cadre_id ?? ""}
                onChange={(event) => {
                  const found = reusable.find((item) => item.cadre_id === event.target.value);
                  setEditing(found ? reuseCadre(found, structure) : newCadre(structure));
                }}
              >
                <option value="">Kader baru</option>
                {reusable.map((item) => (
                  <option key={item.cadre_id} value={item.cadre_id}>
                    {item.name}{item.lastYear ? ` (terakhir ${item.lastYear})` : ""}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <CadreFields value={editing} onChange={setEditing} multiRt={catalog.structureSupported} />
          {match ? <p className="text-xs text-[#003f5a]">Nama ini sudah terdaftar. Identitas kader yang sama akan dipakai kembali.</p> : null}
          {holder ? <p className="text-xs text-destructive">RT/LK ini sudah dipegang oleh {holder.name}.</p> : null}
          <div className="flex gap-2">
            <button type="submit" className={primaryButton} disabled={pending || Boolean(holder)}>{pending ? "Menyimpan..." : "Simpan"}</button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Batal</button>
          </div>
        </form>
      ) : null}
      <input aria-label="Cari kader" className={`${periodInput} max-w-sm`} placeholder="Cari nama kader atau RT/LK" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="data-table w-full min-w-[640px] text-left text-sm">
          <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">No</th>
              <th className="px-3 py-2 font-medium">Nama</th>
              <th className="px-3 py-2 font-medium">RT / LK</th>
              <th className="px-3 py-2 font-medium">Telepon</th>
              <th className="px-3 py-2 font-medium">Jenis</th>
              <th className="px-3 py-2 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">Tidak ada kader.</td></tr>
            ) : shown.map((item, index) => (
              <tr key={item.cadre_id}>
                <td className="px-3 py-2 text-muted-foreground">{index + 1}</td>
                <td className="px-3 py-2 font-medium"><HighlightText text={item.name} query={search} /></td>
                <td className="px-3 py-2"><HighlightText text={areaLabel(item.rt, item.lk) || "—"} query={search} /></td>
                <td className="px-3 py-2"><HighlightText text={item.phone || "—"} query={search} /></td>
                <td className="px-3 py-2"><HighlightText text={item.cadre_type || "—"} query={search} /></td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    <button type="button" className={smallButton} onClick={() => { setAdding(false); setEditing({ ...item }); }}>Ubah</button>
                    <ConfirmButton
                      compact
                      danger
                      pending={pending}
                      label="Keluarkan"
                      message={`Keluarkan ${item.name} dari periode ${year}?`}
                      onConfirm={() => run(() => removePersonnel(year, "cadre", item.cadre_id!))}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TeamManager({ year, catalog }: ManagerProps) {
  const teams = catalog.byYear[year]?.teams ?? [];
  const [editing, setEditing] = useState<TeamDraft | null>(null);
  const [adding, setAdding] = useState(false);
  const { pending, result, run } = usePeriodAction();
  const present = new Set(teams.map((item) => item.team_id));
  const structure = parseStructure(catalog.structures[year]);
  const terms = periodTerms(structure);
  const noun = terms.isNew ? "pendamping" : "tim";
  const reusable = catalog.teams.filter((item) => !present.has(item.team_id) && item.structure === structure);
  const holder = terms.isNew && editing ? teams.find((item) => item.team_id !== editing.team_id && sharesArea(item, editing)) : undefined;

  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{terms.team} {year}</h2>
          <p className="text-sm text-muted-foreground">{teams.length} {noun} pada periode ini.</p>
        </div>
        <button type="button" className={primaryButton} onClick={() => { setAdding(true); setEditing({ ...emptyTeam }); }}>
          Tambah {noun}
        </button>
      </div>
      <ActionMessage result={result} />
      {editing ? (
        <form
          className="space-y-3 rounded-xl border border-[#c0c8c3] bg-[#f4fbf5] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => savePersonnel(year, "team", editing), () => setEditing(null));
          }}
        >
          <h3 className="font-semibold">{adding ? `Tambah ${noun}` : `Ubah ${teamLabel(structure, editing.team_number)}`}</h3>
          {adding && reusable.length > 0 ? (
            <Field label={`Gunakan ${noun} dari periode lain`}>
              <select
                className={periodInput}
                value={editing.team_id ?? ""}
                onChange={(event) => {
                  const found = reusable.find((item) => item.team_id === event.target.value);
                  setEditing(found ? { ...found } : { ...emptyTeam });
                }}
              >
                <option value="">{terms.isNew ? "Pendamping baru" : "Tim baru"}</option>
                {reusable.map((item) => (
                  <option key={item.team_id} value={item.team_id}>{teamLabel(structure, item.team_number)}{item.lastYear ? ` (terakhir ${item.lastYear})` : ""}</option>
                ))}
              </select>
            </Field>
          ) : null}
          <TeamFields value={editing} onChange={setEditing} structure={structure} />
          {holder ? <p className="text-xs text-destructive">RT/LK ini sudah dipegang oleh {holder.team_number}.</p> : null}
          <div className="flex gap-2">
            <button type="submit" className={primaryButton} disabled={pending || Boolean(holder)}>{pending ? "Menyimpan..." : "Simpan"}</button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Batal</button>
          </div>
        </form>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="data-table w-full min-w-[480px] text-left text-sm">
          <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">{terms.isNew ? "Nama" : "Tim"}</th>
              {terms.isNew ? <th className="px-3 py-2 font-medium">RT / LK</th> : null}
              <th className="px-3 py-2 font-medium">{terms.isNew ? "Keterangan" : "Deskripsi"}</th>
              <th className="px-3 py-2 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {teams.length === 0 ? (
              <tr><td colSpan={terms.isNew ? 4 : 3} className="px-3 py-8 text-center text-muted-foreground">Belum ada {noun}.</td></tr>
            ) : teams.map((item) => (
              <tr key={item.team_id}>
                <td className="px-3 py-2 font-medium">{teamLabel(structure, item.team_number)}</td>
                {terms.isNew ? <td className="px-3 py-2">{areaLabel(item.rt, item.lk) || "—"}</td> : null}
                <td className="px-3 py-2">{item.description || "—"}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    <button type="button" className={smallButton} onClick={() => { setAdding(false); setEditing({ ...item }); }}>Ubah</button>
                    <ConfirmButton
                      compact
                      danger
                      pending={pending}
                      label="Keluarkan"
                      message={`Keluarkan ${teamLabel(structure, item.team_number)} dari periode ${year}?`}
                      onConfirm={() => run(() => removePersonnel(year, "team", item.team_id!))}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function OfficialPicker({
  role,
  value,
  onChange,
  catalog,
  structure,
}: {
  role: OfficialRole;
  structure?: PeriodStructure;
  value: OfficialDraft;
  onChange: (value: OfficialDraft) => void;
  catalog: PersonnelCatalog;
}) {
  const label = roleLabel(structure, role);
  const options = [...catalog.officials].sort((a, b) => Number(b.role === role) - Number(a.role === role));
  return (
    <div className="space-y-3">
      <Field label={`Pilih ${label}`}>
        <select
          className={periodInput}
          value={value.official_id ?? ""}
          onChange={(event) => {
            const found = options.find((item) => item.official_id === event.target.value);
            onChange(
              found
                ? { official_id: found.official_id, name: found.name, position: found.role === role ? adaptPosition(found.position, role, structure) : label, nip: found.nip }
                : { name: "", position: label, nip: "" },
            );
          }}
        >
          <option value="">{label} baru</option>
          {options.map((item) => (
            <option key={item.official_id} value={item.official_id}>
              {item.name}{item.role ? ` (${roleLabel(catalog.structures[item.lastYear ?? 0], item.role)} ${item.lastYear})` : ""}
            </option>
          ))}
        </select>
      </Field>
      <OfficialFields value={value} onChange={onChange} />
    </div>
  );
}

export function OfficialManager({ year, catalog, role }: ManagerProps & { role: OfficialRole }) {
  const current = catalog.byYear[year]?.[role] ?? null;
  const structure = parseStructure(catalog.structures[year]);
  const label = roleLabel(structure, role);
  const [editing, setEditing] = useState<OfficialDraft | null>(null);
  const { pending, result, run } = usePeriodAction();

  return (
    <section className={`${card} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{label}</h2>
        {!editing ? (
          <button type="button" className={secondaryButton} onClick={() => setEditing(current ? { ...current } : { name: "", position: label, nip: "" })}>
            {current ? "Ubah" : `Tetapkan ${label}`}
          </button>
        ) : null}
      </div>
      <ActionMessage result={result} />
      {editing ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => savePersonnel(year, role, editing), () => setEditing(null));
          }}
        >
          <OfficialPicker role={role} value={editing} onChange={setEditing} catalog={catalog} structure={structure} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={pending}>{pending ? "Menyimpan..." : "Simpan"}</button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Batal</button>
            {current?.official_id ? (
              <ConfirmButton
                danger
                pending={pending}
                label="Kosongkan"
                message={`Kosongkan ${label} periode ${year}?`}
                onConfirm={() => run(() => removePersonnel(year, role, current.official_id!), () => setEditing(null))}
              />
            ) : null}
          </div>
        </form>
      ) : current ? (
        <div className="text-sm">
          <p className="text-base font-semibold text-[#134235]">{current.name}</p>
          <p className="text-muted-foreground">{current.position}{current.nip ? ` · NIP ${current.nip}` : ""}</p>
        </div>
      ) : (
        <p className="text-sm text-[#97472e]">Belum ditetapkan.</p>
      )}
    </section>
  );
}

export type AreaRow = { id: string; label: string; cadre: string | null; assistant?: string | null; families: number };

export function AreaManager({ areas, unassigned }: { areas: AreaRow[]; unassigned: number }) {
  const [rt, setRt] = useState("");
  const [lk, setLk] = useState("");
  const { pending, result, run } = usePeriodAction();
  const empty = areas.filter((area) => !area.cadre);

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="text-lg font-semibold">Wilayah RT / LK</h2>
        <p className="text-sm text-muted-foreground">
          {areas.length} wilayah · {empty.length} tanpa kader
          {unassigned ? ` · ${unassigned} keluarga belum memiliki RT/LK` : ""}
        </p>
      </div>
      {empty.length > 0 ? (
        <p className="rounded-lg bg-[#fff3ee] px-3 py-2 text-sm text-[#7a3a26]">
          Wilayah tanpa kader: {empty.map((area) => area.label).join(", ")}.
        </p>
      ) : null}
      <ActionMessage result={result} />
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => addArea(rt, lk), () => { setRt(""); setLk(""); });
        }}
      >
        <Field label="RT"><input className={`${periodInput} max-w-24`} value={rt} onChange={(e) => setRt(e.target.value)} maxLength={20} placeholder="01" /></Field>
        <Field label="LK"><input className={`${periodInput} max-w-24`} value={lk} onChange={(e) => setLk(e.target.value)} maxLength={150} placeholder="I" /></Field>
        <button type="submit" className={secondaryButton} disabled={pending || (!rt.trim() && !lk.trim())}>Tambah wilayah</button>
      </form>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {areas.map((area) => (
          <div key={area.id} className={`rounded-lg border px-3 py-2 text-sm ${area.cadre ? "border-border" : "border-[#fe997a] bg-[#fff3ee]"}`}>
            <div className="flex justify-between gap-2">
              <span className="font-medium">{area.label}</span>
              <span className="text-xs text-muted-foreground">{area.families} keluarga</span>
            </div>
            <p className={area.cadre ? "text-muted-foreground" : "font-medium text-[#97472e]"}>{area.cadre ?? "Belum ada kader"}</p>
            {area.assistant !== undefined ? <p className="text-xs text-[#003f5a]">KRS: {area.assistant ?? "Belum ada pendamping"}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}
