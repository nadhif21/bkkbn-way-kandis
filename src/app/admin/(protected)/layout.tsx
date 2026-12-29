import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdministrator } from "@/lib/auth/administrator";
import { LoadingStateProvider } from "@/components/ui/loading-state";
import { loadPeriods } from "@/lib/periods/data";
import { createClient } from "@/lib/supabase/server";

export default function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <LoadingStateProvider>
    <div className="min-h-screen bg-[#f4fbf5]">
      <header className="border-b border-[#c0c8c3] bg-white print:hidden">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/admin/dashboard" className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-[#134235] text-sm font-bold text-white">
              BK
            </span>
            <span>
              <span className="block text-sm font-semibold">BKKBN Way Kandis</span>
              <span className="block text-xs text-muted-foreground">Administrasi</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <AdministratorName />
            </Suspense>
            <Link href="/" className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">
              Halaman publik
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[1280px] gap-6 px-4 py-6 sm:px-6 lg:px-8 md:grid-cols-[220px_minmax(0,1fr)] print:block print:max-w-none print:p-0">
        <aside className="rounded-xl border border-[#c0c8c3] bg-white p-3 md:sticky md:top-6 md:self-start print:hidden">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-muted" />}>
            <PeriodAdminNav />
          </Suspense>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
    </LoadingStateProvider>
  );
}

async function PeriodAdminNav() {
  await requireAdministrator();
  const periods = await loadPeriods(await createClient());
  return <AdminNav periods={periods?.periods ?? []} />;
}

async function AdministratorName() {
  const profile = await requireAdministrator();
  return <span className="hidden text-sm text-muted-foreground lg:inline">{profile.fullName}</span>;
}
