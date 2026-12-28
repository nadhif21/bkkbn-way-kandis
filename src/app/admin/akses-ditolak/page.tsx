import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logout } from "@/app/admin/actions";
import { getAdministratorState } from "@/lib/auth/administrator";

export const metadata: Metadata = {
  title: "Akses Ditolak | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-muted px-4 py-12">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Memeriksa akses...</p>}>
        <AccessDeniedContent />
      </Suspense>
    </main>
  );
}

async function AccessDeniedContent() {
  const state = await getAdministratorState();
  if (state.status === "administrator") redirect("/admin/dashboard");
  if (state.status === "anonymous") redirect("/admin");

  return (
    <section className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Akses ditolak</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {state.status === "unavailable"
          ? state.message
          : "Akun yang sedang masuk tidak terdaftar sebagai administrator, sehingga tidak dapat mengakses halaman administrasi."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <form action={logout}>
          <button type="submit" className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            Keluar
          </button>
        </form>
        <Link href="/" className="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm hover:bg-muted">
          Halaman utama
        </Link>
      </div>
    </section>
  );
}
