"use client";

import { useRouter } from "next/navigation";
import { cloneElement, useId, useState, useTransition, type ReactElement } from "react";
import type { PeriodActionResult } from "@/app/admin/(protected)/pengaturan/periode/actions";

export const periodInput =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60";
export const primaryButton =
  "inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60";
export const secondaryButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-border bg-white px-3 text-sm font-medium hover:bg-muted disabled:opacity-60";
export const smallButton = "inline-flex h-7 items-center rounded-md px-2 text-xs font-medium hover:bg-muted disabled:opacity-60";
export const card = "rounded-xl border border-[#c0c8c3] bg-white p-4 sm:p-5";

export function usePeriodAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PeriodActionResult | null>(null);
  function run(action: () => Promise<PeriodActionResult>, onSuccess?: () => void, refresh = true) {
    setResult(null);
    startTransition(async () => {
      try {
        const next = await action();
        setResult(next);
        if (next.ok) {
          onSuccess?.();
          if (refresh) router.refresh();
        }
      } catch {
        setResult({ ok: false, message: "Permintaan gagal diproses. Silakan coba lagi." });
      }
    });
  }
  return { pending, result, setResult, run };
}

export function ActionMessage({ result }: { result: PeriodActionResult | null }) {
  if (!result) return null;
  return (
    <p
      role={result.ok ? "status" : "alert"}
      className={`rounded-lg px-3 py-2 text-sm ${result.ok ? "bg-[#eff5ef] text-[#134235]" : "bg-destructive/10 text-destructive"}`}
    >
      {result.message}
    </p>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactElement<{ id?: string }>; className?: string }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className ?? ""}`}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

export function ConfirmButton({
  label,
  message,
  onConfirm,
  pending,
  danger = false,
  compact = false,
}: {
  label: string;
  message: string;
  onConfirm: () => void;
  pending?: boolean;
  danger?: boolean;
  compact?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => setConfirming(true)}
        className={`${compact ? smallButton : secondaryButton} ${danger ? "text-destructive" : ""}`}
      >
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 p-2 text-left">
      <span className="text-xs">{message}</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
        className={`inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-white ${danger ? "bg-destructive" : "bg-primary"}`}
      >
        Ya, lanjutkan
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="inline-flex h-7 items-center rounded-md border border-border px-2 text-xs">
        Batal
      </button>
    </span>
  );
}

export function normalizeRt(value: string) {
  const text = value.trim().replace(/^rt[\s.:]*/i, "").trim();
  return /^\d{1,2}$/.test(text) ? text.padStart(2, "0") : text;
}

export function normalizeLk(value: string) {
  return value.trim().replace(/^(lk|lingkungan)[\s.:]*/i, "").trim().toUpperCase();
}

export function areaKey(rt: string, lk: string) {
  const r = normalizeRt(rt);
  const l = normalizeLk(lk);
  return r || l ? `${r}|${l}` : "";
}

export function areaKeys(rt: string, lk: string) {
  const parts = rt.split(/[/,;]/).map(normalizeRt).filter(Boolean);
  if (parts.length === 0) {
    const key = areaKey("", lk);
    return key ? [key] : [];
  }
  return [...new Set(parts)].map((part) => areaKey(part, lk));
}

export function sharesArea(a: { rt: string; lk: string }, b: { rt: string; lk: string }) {
  const keys = areaKeys(a.rt, a.lk);
  return areaKeys(b.rt, b.lk).some((key) => keys.includes(key));
}
