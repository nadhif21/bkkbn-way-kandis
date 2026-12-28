"use client";

import { useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLoadingState } from "./loading-state";

export function RealtimeFilterForm({
  action,
  className,
  role,
  children,
}: {
  action?: string;
  className?: string;
  role?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, startTransition] = useTransition();
  const { setTransitionPending } = useLoadingState();

  useEffect(() => {
    setTransitionPending(pending);
    return () => setTransitionPending(false);
  }, [pending, setTransitionPending]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function navigate(form: HTMLFormElement) {
    const year = form.elements.namedItem("tahun");
    if (year instanceof HTMLInputElement) {
      const value = year.value.trim();
      if (value && !/^\d{4}$/.test(value)) return;
    }

    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form).entries()) {
      if (typeof value !== "string") continue;
      const text = value.trim();
      const field = form.elements.namedItem(key);
      const keepEmpty = field instanceof HTMLInputElement && field.dataset.keepEmpty !== undefined;
      if (text || keepEmpty) params.set(key, text);
    }
    params.delete("halaman");
    if ((params.get("jenis") ?? "kesertaan-kb") !== "kesertaan-kb" || params.get("kader")) {
      params.delete("nama_pkkbd");
      params.delete("nama_plkb");
    }

    // Pilihan rentang baru menampilkan bulan awal dan akhir setelah render.
    // Gunakan nilai bawaan kedua pilihan itu agar rentang langsung dapat diterapkan.
    if (params.get("bulan") === "rentang") {
      if (!params.get("bulan_dari")) params.set("bulan_dari", "1");
      if (!params.get("bulan_sampai")) params.set("bulan_sampai", "12");
    } else {
      params.delete("bulan_dari");
      params.delete("bulan_sampai");
    }

    const path = action || pathname;
    const query = params.toString();
    const next = query ? `${path}?${query}` : path;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next === current) return;
    startTransition(() => {
      router.replace(next, { scroll: false });
    });
  }

  function schedule(form: HTMLFormElement, delay: number) {
    if (timer.current) clearTimeout(timer.current);
    if (delay === 0) {
      navigate(form);
      return;
    }
    timer.current = setTimeout(() => navigate(form), delay);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    schedule(event.currentTarget, 0);
  }

  return (
    <form
      method="get"
      action={action}
      className={className}
      role={role}
      onSubmit={handleSubmit}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) schedule(event.currentTarget, 0);
      }}
      onInput={(event) => {
        if (event.target instanceof HTMLInputElement && event.target.type !== "hidden") {
          schedule(event.currentTarget, 350);
        }
      }}
    >
      {children}
    </form>
  );
}
