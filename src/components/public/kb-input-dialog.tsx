"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveKbInput, type KbInputState } from "@/app/(public)/data/kb-input-action";
import { KB_CODES, MONTHS, REASONS_NOT_KB } from "@/lib/modules/definitions";

export type KbInputPerson = {
  id: string;
  cadre: string;
  husband: string;
  wife: string;
  birthDate: string;
  age: string;
  updatedAt: string;
};

const initialState: KbInputState = { status: "idle" };

const KB_METHOD_LABELS: Record<string, string> = {
  I: "IUD (I)",
  OW: "MOW (OW)",
  OP: "MOP (OP)",
  IP: "IMPLAN (IP)",
  S: "SUNTIK (S)",
  P: "PIL (P)",
  K: "KONDOM (K)",
};

const REASON_LABELS: Record<string, string> = {
  HAMIL: "HAMIL",
  IAS: "IAS (INGIN ANAK SEGERA)",
  IAT: "IAT (INGIN ANAK TUNDA)",
  TIA: "TIA (TIDAK INGIN ANAK)",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-teal-600 focus-visible:ring-3 focus-visible:ring-teal-600/30";
const readonlyClass =
  "w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-700";

export function KbInputDialog({
  person,
  onClose,
  onSaved,
}: {
  person: KbInputPerson | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (person && !dialog.open) dialog.showModal();
    if (!person && dialog.open) dialog.close();
  }, [person]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="kb-input-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto max-h-[90vh] w-[min(100%-2rem,32rem)] overflow-y-auto rounded-2xl border border-[#c0c8c3] bg-white p-0 text-[#161d19] shadow-[0_12px_32px_rgb(0_0_0_/_0.16)]"
    >
      {person ? <KbInputForm key={person.id} person={person} onClose={onClose} onSaved={onSaved} /> : null}
    </dialog>
  );
}

function KbInputForm({
  person,
  onClose,
  onSaved,
}: {
  person: KbInputPerson;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const router = useRouter();
  const action = saveKbInput.bind(null, person.id);
  const [state, formAction, pending] = useActionState(action, initialState);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (state.status !== "success") return;
    onSaved(state.message ?? "Data berhasil disimpan.");
    router.refresh();
    onClose();
  }, [state.status, state.message, router, onClose, onSaved]);

  return (
    <form action={formAction} className="space-y-4 p-5 sm:p-6">
      <input type="hidden" name="expected_updated_at" value={person.updatedAt} />
      <div className="flex items-start justify-between gap-4">
        <h2 id="kb-input-title" className="font-heading text-xl font-semibold">
          Input Data KB/Bulan
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <span className="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor={`kb-website-${person.id}`}>Website</label>
        <input id={`kb-website-${person.id}`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {state.status === "error" && state.message ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.message}
        </div>
      ) : null}

      <ReadOnlyField id="kb-cadre" label="Nama Kader" value={person.cadre} />
      <ReadOnlyField id="kb-husband" label="Nama KK" value={person.husband} />
      <ReadOnlyField id="kb-wife" label="Nama Istri" value={person.wife} />
      <ReadOnlyField id="kb-birth" label="Tanggal Lahir Istri" value={person.birthDate} />
      <ReadOnlyField id="kb-age" label="Umur Istri" value={person.age} />

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-800">
          Status KB <span className="text-red-600">*</span>
        </legend>
        <div className="flex flex-wrap gap-5">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="statusKB"
              value="KB"
              required
              checked={status === "KB"}
              onChange={() => setStatus("KB")}
              className="size-4"
            />
            KB
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="statusKB"
              value="TIDAK KB"
              required
              checked={status === "TIDAK KB"}
              onChange={() => setStatus("TIDAK KB")}
              className="size-4"
            />
            TIDAK KB
          </label>
        </div>
      </fieldset>

      {status === "KB" ? (
        <>
          <div>
            <label htmlFor="kb-month" className="mb-1.5 block text-sm font-medium text-slate-800">
              Bulan <span className="text-red-600">*</span>
            </label>
            <select id="kb-month" name="bulan" required defaultValue="" className={inputClass}>
              <option value="">Pilih Bulan</option>
              {MONTHS.map((month) => (
                <option key={month.column} value={month.column}>
                  {month.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="kb-method" className="mb-1.5 block text-sm font-medium text-slate-800">
              Jenis KB <span className="text-red-600">*</span>
            </label>
            <select id="kb-method" name="jenisKB" required defaultValue="" className={inputClass}>
              <option value="">Pilih Jenis KB</option>
              {KB_CODES.map((code) => (
                <option key={code.value} value={code.value}>
                  {KB_METHOD_LABELS[code.value] ?? code.label}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}

      {status === "TIDAK KB" ? (
        <div>
          <label htmlFor="kb-reason" className="mb-1.5 block text-sm font-medium text-slate-800">
            Alasan Tidak KB <span className="text-red-600">*</span>
          </label>
          <select id="kb-reason" name="alasanTidakKB" required defaultValue="" className={inputClass}>
            <option value="">Pilih Alasan</option>
            {REASONS_NOT_KB.map((reason) => (
              <option key={reason.value} value={reason.value}>
                {REASON_LABELS[reason.value] ?? reason.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan..." : "Simpan Data KB"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-5 text-sm font-medium hover:bg-slate-50"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

function ReadOnlyField({ id, label, value }: { id: string; label: string; value: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <input id={id} value={value} readOnly className={readonlyClass} />
    </div>
  );
}
