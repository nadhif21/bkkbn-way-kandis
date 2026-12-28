"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const groups = [
  {
    label: "Utama",
    items: [{ href: "/admin/dashboard", label: "Dashboard" }],
  },
  {
    label: "TPK",
    items: [{ href: "/admin/tpk", label: "Pendampingan TPK" }],
  },
  {
    label: "SUB PPKBD",
    items: [
      { href: "/admin/sub/akseptor", label: "Akseptor KB" },
      { href: "/admin/sub/data-kerja", label: "Data Kerja" },
      { href: "/admin/sub/kesertaan-kb", label: "Kesertaan KB" },
    ],
  },
  {
    label: "Master Data",
    items: [
      { href: "/admin/master/kader", label: "Kader" },
      { href: "/admin/master/tim-tpk", label: "Tim TPK" },
    ],
  },
  {
    label: "Laporan",
    items: [
      { href: "/admin/laporan", label: "Laporan dan Ekspor" },
      { href: "/admin/arsip-laporan", label: "Arsip Laporan" },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      { href: "/admin/pengaturan/periode", label: "Manajemen Periode" },
      { href: "/admin/pengaturan", label: "Identitas Wilayah" },
      { href: "/admin/pengaturan/tanda-tangan", label: "Tanda Tangan" },
      { href: "/admin/pengaturan/migrasi-data", label: "Migrasi Data Lama" },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin/pengaturan") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        type="button"
        className="mb-3 inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm md:hidden"
        aria-expanded={open}
        aria-controls="admin-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Tutup menu" : "Menu administrasi"}
      </button>
      <nav
        id="admin-navigation"
        aria-label="Menu administrasi"
        className={`${open ? "block" : "hidden"} space-y-5 md:block`}
      >
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`block rounded-lg px-3 py-2 text-sm ${
                        active
                          ? "bg-teal-700 font-medium text-white"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
