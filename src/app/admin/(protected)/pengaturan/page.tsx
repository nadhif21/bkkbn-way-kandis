import { FormSkeleton } from "@/components/ui/loading-skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Notice, ErrorNotice } from "@/components/admin/notice";
import { PinForm, ProfileForm, ReportSettingsForm } from "@/components/admin/settings-forms";
import { requireAdministrator } from "@/lib/auth/administrator";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Pengaturan | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Pengaturan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Identitas wilayah digunakan pada dokumen laporan. Profil administrator hanya dapat diubah oleh administrator yang bersangkutan.
        </p>
      </div>
      <Suspense fallback={<FormSkeleton />}>
        <SettingsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SettingsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireAdministrator();
  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("report_settings")
    .select("province, city, district, village, environment, rt_number")
    .limit(1)
    .maybeSingle();

  const initial: Record<string, string> = {};
  if (data) {
    for (const [key, value] of Object.entries(data)) initial[key] = value == null ? "" : String(value);
  }

  return (
    <div className="space-y-6">
      <Notice code={params.pesan} />
      {error ? <ErrorNotice message={describeDatabaseError(error)} /> : null}
      <section className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Identitas wilayah laporan</h2>
        <ReportSettingsForm initial={initial} />
      </section>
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
  );
}
