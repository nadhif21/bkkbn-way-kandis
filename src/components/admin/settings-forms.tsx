"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/admin/(protected)/actions";
import { changeAdminPin, saveProfile, saveReportSettings } from "@/app/admin/(protected)/pengaturan/actions";

const initialState: FormState = { status: "idle" };
const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive";

const regionFields = [
  ["province", "Provinsi", true],
  ["city", "Kabupaten/Kota", true],
  ["district", "Kecamatan", true],
  ["village", "Kelurahan", true],
  ["environment", "Lingkungan", false],
  ["rt_number", "RT", false],
] as const;

function Alert({ state }: { state: FormState }) {
  if (state.status === "success" && state.message) {
    return (
      <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
        {state.message}
      </div>
    );
  }
  if (state.status !== "error" || !state.message) return null;
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {state.message}
    </div>
  );
}

export function ReportSettingsForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState(saveReportSettings, initialState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Alert state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        {regionFields.map(([name, label, required]) => (
          <div key={name}>
            <label htmlFor={`region-${name}`} className="mb-1.5 block text-sm font-medium">
              {label}
              {required ? <span className="text-destructive"> *</span> : null}
            </label>
            <input
              id={`region-${name}`}
              name={name}
              defaultValue={state.values?.[name] ?? initial[name] ?? ""}
              maxLength={150}
              aria-invalid={Boolean(state.errors?.[name])}
              className={inputClass}
            />
            {state.errors?.[name] ? <p className="mt-1 text-xs text-destructive">{state.errors[name]}</p> : null}
          </div>
        ))}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Simpan identitas wilayah"}
      </button>
    </form>
  );
}

export function PinForm() {
  const [state, action, pending] = useActionState(changeAdminPin, initialState);
  const fields = [
    ["current_pin", "PIN saat ini", "current-password"],
    ["new_pin", "PIN baru", "new-password"],
    ["confirm_pin", "Ulangi PIN baru", "new-password"],
  ] as const;
  return (
    <form action={action} className="space-y-4" noValidate key={state.status === "success" ? state.message : "pin"}>
      <Alert state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        {fields.map(([name, label, autoComplete]) => (
          <div key={name}>
            <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
              {label}
            </label>
            <input
              id={name}
              name={name}
              type="password"
              inputMode="numeric"
              autoComplete={autoComplete}
              pattern="[0-9]{4}"
              minLength={4}
              maxLength={4}
              required
              className={`${inputClass} text-center tracking-[0.4em]`}
            />
          </div>
        ))}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Ubah PIN"}
      </button>
    </form>
  );
}

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, action, pending] = useActionState(saveProfile, initialState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Alert state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium">
            Nama administrator
          </label>
          <input id="profile-name" name="full_name" defaultValue={fullName} maxLength={150} className={inputClass} />
          {state.errors?.full_name ? <p className="mt-1 text-xs text-destructive">{state.errors.full_name}</p> : null}
        </div>
        {email ? (
          <div>
            <label htmlFor="profile-email" className="mb-1.5 block text-sm font-medium">
              Email
            </label>
            <input id="profile-email" value={email} readOnly className={`${inputClass} bg-muted`} />
          </div>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Simpan profil"}
      </button>
    </form>
  );
}
