"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/admin/(protected)/actions";
import {
  deleteSignature,
  updateSignature,
  uploadSignature,
} from "@/app/admin/(protected)/pengaturan/tanda-tangan/actions";
import { ConfirmAction } from "@/components/admin/confirm-action";

const initialState: FormState = { status: "idle" };
const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

function Alert({ state }: { state: FormState }) {
  if (state.status !== "error" || !state.message) return null;
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {state.message}
      {state.errors
        ? Object.values(state.errors).map((error) => (
            <span key={error} className="block">
              {error}
            </span>
          ))
        : null}
    </div>
  );
}

function CadreNameSelect({
  id,
  cadres,
  defaultValue,
}: {
  id: string;
  cadres: string[];
  defaultValue: string;
}) {
  const options = defaultValue && !cadres.includes(defaultValue) ? [defaultValue, ...cadres] : cadres;
  return (
    <select id={id} name="signer_name" defaultValue={defaultValue} className={inputClass}>
      <option value="">{cadres.length === 0 ? "Belum ada kader Sub PPKBD" : "Pilih kader Sub PPKBD"}</option>
      {options.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );
}

export function SignatureUploadForm({ cadres }: { cadres: string[] }) {
  const [state, action, pending] = useActionState(uploadSignature, initialState);
  const [signerType, setSignerType] = useState(state.values?.signer_type ?? "kader_sub_ppkbd");
  return (
    <form action={action} className="space-y-4" noValidate>
      <Alert state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="signer_type" className="mb-1.5 block text-sm font-medium">Jenis penanda tangan</label>
          <select
            id="signer_type"
            name="signer_type"
            value={signerType}
            onChange={(event) => setSignerType(event.target.value)}
            className={inputClass}
          >
            <option value="kader_sub_ppkbd">Kader Sub PPKBD</option>
            <option value="plkb">PLKB</option>
          </select>
        </div>
        <div>
          <label htmlFor="signature-file" className="mb-1.5 block text-sm font-medium">Gambar tanda tangan (PNG/JPEG, maks. 2 MB)</label>
          <input id="signature-file" name="file" type="file" accept="image/png,image/jpeg" className={inputClass} />
        </div>
        <div>
          <label htmlFor="signer_name" className="mb-1.5 block text-sm font-medium">
            {signerType === "kader_sub_ppkbd" ? "Nama kader" : "Nama penanda tangan"}
          </label>
          {signerType === "kader_sub_ppkbd" ? (
            <CadreNameSelect
              key="kader"
              id="signer_name"
              cadres={cadres}
              defaultValue={state.values?.signer_name ?? ""}
            />
          ) : (
            <input
              key="plkb"
              id="signer_name"
              name="signer_name"
              defaultValue={state.values?.signer_type === "plkb" ? (state.values?.signer_name ?? "") : ""}
              maxLength={150}
              className={inputClass}
            />
          )}
        </div>
        <div>
          <label htmlFor="signer_position" className="mb-1.5 block text-sm font-medium">Jabatan</label>
          <input id="signer_position" name="signer_position" defaultValue={state.values?.signer_position ?? ""} maxLength={150} className={inputClass} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Tanda tangan baru menjadi aktif. Tanda tangan aktif sebelumnya untuk jenis yang sama dinonaktifkan.
      </p>
      <button type="submit" disabled={pending} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60">
        {pending ? "Mengunggah..." : "Unggah tanda tangan"}
      </button>
    </form>
  );
}

export function SignatureEditForm({
  id,
  signerName,
  signerPosition,
  isActive,
  signerType,
  cadres,
}: {
  id: string;
  signerName: string;
  signerPosition: string;
  isActive: boolean;
  signerType: string;
  cadres: string[];
}) {
  const [state, action, pending] = useActionState(updateSignature.bind(null, id), initialState);
  return (
    <div className="space-y-3">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <Alert state={state} />
        <div>
          <label htmlFor={`name-${id}`} className="mb-1 block text-xs font-medium">
            {signerType === "kader_sub_ppkbd" ? "Nama kader" : "Nama"}
          </label>
          {signerType === "kader_sub_ppkbd" ? (
            <CadreNameSelect id={`name-${id}`} cadres={cadres} defaultValue={signerName} />
          ) : (
            <input id={`name-${id}`} name="signer_name" defaultValue={signerName} className={inputClass} />
          )}
        </div>
        <div>
          <label htmlFor={`position-${id}`} className="mb-1 block text-xs font-medium">Jabatan</label>
          <input id={`position-${id}`} name="signer_position" defaultValue={signerPosition} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`active-${id}`} className="mb-1 block text-xs font-medium">Aktif</label>
          <select id={`active-${id}`} name="is_active" defaultValue={isActive ? "true" : "false"} className={inputClass}>
            <option value="true">Ya</option>
            <option value="false">Tidak</option>
          </select>
        </div>
        <button type="submit" disabled={pending} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted disabled:opacity-60">
          {pending ? "Menyimpan..." : "Simpan"}
        </button>
      </form>
      <ConfirmAction
        action={deleteSignature.bind(null, id)}
        label="Hapus tanda tangan"
        confirmMessage="Hapus tanda tangan beserta berkasnya?"
        returnTo="/admin/pengaturan/tanda-tangan"
      />
    </div>
  );
}
