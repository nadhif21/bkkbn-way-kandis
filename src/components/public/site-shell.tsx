import Link from "next/link";
import { Suspense } from "react";
import { PublicNavigation } from "./public-navigation";

export function PublicHeader() {
  return (
    <header className="border-b border-[#c0c8c3] bg-white print:hidden">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-4 sm:px-6 lg:px-8 lg:flex-row lg:items-center lg:justify-between">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#134235] font-heading text-sm font-bold text-white">
            BK
          </span>
          <span>
            <span className="block font-heading font-semibold text-[#161d19]">BKKBN Way Kandis</span>
            <span className="block text-xs text-[#404945]">Kelurahan Way Kandis, Kota Bandar Lampung</span>
          </span>
        </Link>
        <Suspense
          fallback={
            <nav aria-label="Navigasi utama" className="flex flex-wrap gap-1">
              {["Beranda", "Laporan"].map((label) => (
                <span key={label} className="rounded-lg px-3 py-2 text-sm font-semibold text-[#404945]">
                  {label}
                </span>
              ))}
            </nav>
          }
        >
          <PublicNavigation />
        </Suspense>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-[#c0c8c3] bg-white print:hidden">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-6 text-sm text-[#404945] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>Sistem Informasi BKKBN Kelurahan Way Kandis</p>
        <Link href="/admin" className="inline-flex items-center gap-1 text-[#003f5a] hover:underline">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">admin_panel_settings</span>
          Masuk administrator
        </Link>
      </div>
    </footer>
  );
}
