import { TableSkeleton } from "@/components/ui/loading-skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/login-form";
import { getAdministratorState } from "@/lib/auth/administrator";

export const metadata: Metadata = {
  title: "Masuk Administrator | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-muted px-4 py-12">
      <section className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-sm font-medium text-teal-700">BKKBN Way Kandis</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Masuk Administrator</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Masukkan PIN 4 digit administrator untuk mengelola seluruh data dan pengaturan.
        </p>
        <div className="mt-6">
          <Suspense fallback={<TableSkeleton />}>
            <LoginContent />
          </Suspense>
        </div>
        <Link href="/" className="mt-6 inline-block text-sm text-muted-foreground hover:text-foreground">
          ← Kembali ke halaman utama
        </Link>
      </section>
    </main>
  );
}

async function LoginContent() {
  const state = await getAdministratorState();
  if (state.status === "administrator") {
    redirect("/admin/dashboard");
  }
  return (
    <>
      {state.status === "not-administrator" ? (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Sesi saat ini tidak terdaftar sebagai administrator.
        </p>
      ) : null}
      <LoginForm />
    </>
  );
}
