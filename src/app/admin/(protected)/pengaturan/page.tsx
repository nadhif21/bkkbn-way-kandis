import type { Metadata } from "next";
import { Notice } from "@/components/admin/notice";
import { PinForm, ProfileForm } from "@/components/admin/settings-forms";
import { requireAdministrator } from "@/lib/auth/administrator";

export const metadata: Metadata = {
  title: "PIN Administrator | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireAdministrator();
  const params = await searchParams;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">PIN Administrator</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Profil dan PIN hanya dapat diubah oleh administrator yang sedang masuk.
        </p>
      </div>
      <div className="space-y-6">
        <Notice code={params.pesan} />
        <section className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">Profil administrator</h2>
          <ProfileForm fullName={profile.fullName} email={profile.email} />
        </section>
        <section className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <h2 className="mb-1 text-lg font-semibold">PIN administrator</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            PIN terdiri dari 4 angka dan digunakan untuk masuk ke halaman administrasi. Setelah PIN diubah, sesi PIN lain akan dikeluarkan.
          </p>
          <PinForm />
        </section>
      </div>
    </>
  );
}
