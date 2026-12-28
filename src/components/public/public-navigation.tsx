"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  { href: "/", label: "Beranda" },
  { href: "/laporan", label: "Laporan" },
];

export function PublicNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigasi utama" className="flex flex-wrap gap-1">
      {navigation.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              active
                ? "bg-[#134235] text-white"
                : "text-[#404945] hover:bg-[#eff5ef] hover:text-[#134235]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
