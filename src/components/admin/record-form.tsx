"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveRecord, type FormState } from "@/app/admin/(protected)/actions";
import type { FieldDefinition, FieldOption } from "@/lib/modules/types";
import { AreaSelect } from "@/components/ui/area-select";

type RecordFormProps = {
  moduleKey: string;
  recordId: string | null;
  fields: FieldDefinition[];
  initialValues: Record<string, string>;
  referenceOptions: Record<string, FieldOption[]>;
  cancelHref: string;
  returnTo: string;
  periodYear?: number;
};

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive";

const initialState: FormState = { status: "idle" };

export function RecordForm({
  moduleKey,
  recordId,
  fields,
  initialValues,
  referenceOptions,
  cancelHref,
  returnTo,
  periodYear,
}: RecordFormProps) {
  const action = saveRecord.bind(null, moduleKey, recordId);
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
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="return_to" value={returnTo} />
      {periodYear ? <input type="hidden" name="period_year" value={periodYear} /> : null}

      {state.status === "error" && state.message ? (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {state.message}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `field-${field.name}`;
          const error = state.errors?.[field.name];
          const value = valueFor(field);
          const describedBy = [field.help ? `${id}-help` : null, error ? `${id}-error` : null]
            .filter(Boolean)
            .join(" ");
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
              <select key={formVersion}
                id={id}
                name={field.name}
                defaultValue={value === "false" ? "false" : "true"}
                aria-describedby={describedBy || undefined}
                className={inputClass}
              >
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
              field.type === "reference" && field.reference
                ? referenceOptions[field.reference] ?? []
                : field.options ?? [];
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
            const inputType =
              field.type === "date"
                ? "date"
                : field.type === "integer" || field.type === "number"
                  ? "number"
                  : "text";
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
              <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
                {field.label}
                {field.required ? <span className="text-destructive"> *</span> : null}
              </label>
              {control}
              {field.help ? (
                <p id={`${id}-help`} className="mt-1 text-xs text-muted-foreground">
                  {field.help}
                </p>
              ) : null}
              {error ? (
                <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 border-t border-border pt-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60"
        >
          {pending ? "Menyimpan..." : "Simpan"}
        </button>
        <Link
          href={cancelHref}
          className="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted"
        >
          Batal
        </Link>
      </div>
    </form>
  );
}
