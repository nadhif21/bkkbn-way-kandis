"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/admin/(protected)/actions";
import { archiveReport } from "@/app/admin/(protected)/laporan/actions";

const initialState: FormState = { status: "idle" };

export function ArchiveForm({
  filters,
  defaultTitle,
  placeholder,
}: {
  filters: Record<string, string>;
  defaultTitle: string;
  placeholder?: string;
}) {
  const [state, action, pending] = useActionState(archiveReport, initialState);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      {Object.entries(filters).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <div className="flex-1">
        <label htmlFor="archive-title" className="mb-1 block text-xs font-medium text-muted-foreground">
          Judul arsip
        </label>
        <input
          id="archive-title"
          name="judul"
          defaultValue={defaultTitle}
          placeholder={placeholder}
          maxLength={200}
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center justify-center rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan arsip..." : "Simpan PDF ke arsip"}
      </button>
      {state.status === "error" && state.message ? (
        <p role="alert" className="text-sm text-destructive sm:basis-full">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
