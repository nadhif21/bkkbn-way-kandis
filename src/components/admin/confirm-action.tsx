"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/admin/(protected)/actions";

type ConfirmActionProps = {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  label: string;
  confirmMessage: string;
  returnTo: string;
  tone?: "danger" | "neutral";
  compact?: boolean;
};

const initialState: FormState = { status: "idle" };

export function ConfirmAction({
  action,
  label,
  confirmMessage,
  returnTo,
  tone = "danger",
  compact = false,
}: ConfirmActionProps) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const [confirming, setConfirming] = useState(false);

  const buttonClass =
    tone === "danger"
      ? "text-destructive hover:bg-destructive/10"
      : "text-foreground hover:bg-muted";

  if (!confirming) {
    return (
      <div className="inline-flex flex-col items-start gap-1">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`inline-flex items-center rounded-md px-2 font-medium ${compact ? "h-7 text-xs" : "h-9 border border-border text-sm"} ${buttonClass}`}
        >
          {label}
        </button>
        {state.status === "error" && state.message ? (
          <span role="alert" className="text-xs text-destructive">
            {state.message}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
      <input type="hidden" name="return_to" value={returnTo} />
      <span className="text-xs">{confirmMessage}</span>
      <button
        type="submit"
        disabled={pending}
        className={`inline-flex h-7 items-center rounded-md px-2 text-xs font-medium disabled:opacity-60 ${
          tone === "danger" ? "bg-destructive text-white" : "bg-primary text-primary-foreground"
        }`}
      >
        {pending ? "Memproses..." : "Ya, lanjutkan"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="inline-flex h-7 items-center rounded-md border border-border px-2 text-xs"
      >
        Batal
      </button>
      {state.status === "error" && state.message ? (
        <span role="alert" className="w-full text-xs text-destructive">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
