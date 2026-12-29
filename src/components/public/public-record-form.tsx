"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { savePublicRecord, type PublicFormState } from "@/app/(public)/data/actions";
import type { FieldDefinition, FieldOption } from "@/lib/modules/types";
import { AreaSelect } from "@/components/ui/area-select";

type Props = {
  moduleKey: string;
  recordId: string | null;
  fields: FieldDefinition[];
  initialValues: Record<string, string>;
  referenceOptions: Record<string, FieldOption[]>;
  cancelHref: string;
  expectedUpdatedAt?: string;
  verification?: { label: string; hint: string };
  periodYear?: number | null;
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-teal-600 focus-visible:ring-3 focus-visible:ring-teal-600/30 aria-invalid:border-red-600";

const initialState: PublicFormState = { status: "idle" };

export function PublicRecordForm({
  moduleKey,
  recordId,
  fields,
  initialValues,
  referenceOptions,
  cancelHref,
  expectedUpdatedAt,
  verification,
  periodYear,
}: Props) {
  const action = savePublicRecord.bind(null, moduleKey, recordId);
  const [state, formAction, pending] = useActionState(action, initialState);

  const [seenState, setSeenState] = useState(state);
  const [formVersion, setFormVersion] = useState(0);
  if (seenState !== state) {
    setSeenState(state);
    setFormVersion(formVersion + 1);
  }

  const valueFor = (field: FieldDefinition) =>
    state.values?.[field.name] ?? initialValues[field.name] ?? field.defaultValue ?? "";

  return (
    <form action={formAction} className="space-y-6">
      {periodYear ? <input type="hidden" name="period_year" value={periodYear} /> : null}
      {expectedUpdatedAt ? <input type="hidden" name="expected_updated_at" value={expectedUpdatedAt} /> : null}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {state.status === "error" && state.message ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.message}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `field-${field.name}`;
          const error = state.errors?.[field.name];
          const value = valueFor(field);
          const describedBy = [field.help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
          const wide = field.type === "textarea" || field.type === "reference";

          let control: React.ReactNode;
          if (field.type === "textarea") {
            control = (
              <textarea
                id={id}
                name={field.name}
                defaultValue={value}
                rows={3}
                maxLength={field.maxLength}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy || undefined}
                className={inputClass}
              />
            );
          } else if (field.type === "boolean") {
            control = (
              <select key={formVersion} id={id} name={field.name} defaultValue={value === "false" ? "false" : "true"} className={inputClass}>
                <option value="true">Ya</option>
                <option value="false">Tidak</option>
              </select>
            );
          } else if (field.reference === "areas") {
            control = (
              <AreaSelect
                key={formVersion}
                id={id}
                name={field.name}
                defaultValue={value}
                options={referenceOptions.areas ?? []}
                className={inputClass}
                invalid={Boolean(error)}
                describedBy={describedBy || undefined}
              />
            );
          } else if (field.type === "select" || field.type === "month" || field.type === "kb-code" || field.type === "reference") {
            const options =
              field.type === "reference" && field.reference ? referenceOptions[field.reference] ?? [] : field.options ?? [];
            const hasValue = options.some((option) => option.value === value);
            control = (
              <select key={formVersion}
                id={id}
                name={field.name}
                defaultValue={value}
                required={field.required}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy || undefined}
                className={inputClass}
              >
                <option value="">{field.required ? "Pilih..." : "— Kosong —"}</option>
                {value && !hasValue ? <option value={value}>Pilihan saat ini</option> : null}
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            );
          } else {
            const inputType = field.type === "date" ? "date" : field.type === "integer" || field.type === "number" ? "number" : "text";
            control = (
              <input
                id={id}
                name={field.name}
                type={inputType}
                defaultValue={value}
                required={field.required}
                maxLength={field.maxLength}
                min={periodYear && field.name === "reporting_date" ? `${periodYear}-01-01` : field.type === "number" || field.type === "integer" ? field.min : undefined}
                max={periodYear && field.name === "reporting_date" ? `${periodYear}-12-31` : field.type === "number" || field.type === "integer" ? field.max : undefined}
                step={field.type === "integer" ? 1 : field.type === "number" ? "0.01" : undefined}
                inputMode={field.name.includes("nik") || field.name.includes("phone") || field.name === "family_card_number" ? "numeric" : undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy || undefined}
                className={inputClass}
              />
            );
          }

          return (
            <div key={field.name} className={wide ? "sm:col-span-2" : undefined}>
              <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
                {field.label}
                {field.required ? <span className="text-red-600"> *</span> : null}
              </label>
              {control}
              {field.help ? (
                <p id={`${id}-help`} className="mt-1 text-xs text-slate-500">
                  {field.help}
                </p>
              ) : null}
              {error ? (
                <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {recordId && verification ? (
        <fieldset className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <legend className="px-1 text-sm font-semibold text-amber-900">Verifikasi perubahan</legend>
          <div>
            <label htmlFor="confirmation" className="mb-1.5 block text-sm font-medium text-slate-800">
              Konfirmasi {verification.label.toLowerCase()} <span className="text-red-600">*</span>
            </label>
            <input
              id="confirmation"
              name="confirmation"
              defaultValue={state.values?.confirmation ?? ""}
              required
              maxLength={200}
              autoComplete="off"
              aria-describedby="confirmation-help"
              className={inputClass}
            />
            <p id="confirmation-help" className="mt-1 text-xs text-slate-600">
              {verification.hint}
            </p>
          </div>
          <label className="flex items-start gap-2 text-sm text-slate-800">
            <input type="checkbox" name="confirmed" required className="mt-1 size-4" aria-invalid={Boolean(state.errors?.confirmed)} />
            <span>
              Saya memastikan bahwa saya berwenang memperbarui data ini dan perubahan yang saya buat sudah benar.
            </span>
          </label>
        </fieldset>
      ) : null}

      <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan..." : recordId ? "Simpan perubahan" : "Simpan data"}
        </button>
        <Link href={cancelHref} className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-5 text-sm font-medium hover:bg-slate-50">
          Batal
        </Link>
      </div>
    </form>
  );
}
