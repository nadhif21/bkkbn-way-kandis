import { FormSkeleton } from "@/components/ui/loading-skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";
import { MigrationForms } from "@/components/admin/migration-forms";
import { requireAdministrator } from "@/lib/auth/administrator";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Migrasi Data Lama | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

export default function MigrationPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Migrasi Data Lama</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pindahkan data dari Google Sheets website lama ke database baru. Website lama dan sumber datanya tetap dipertahankan.
        </p>
      </div>
      <Suspense fallback={<FormSkeleton />}>
        <MigrationContent />
      </Suspense>
    </>
  );
}

async function MigrationContent() {
  await requireAdministrator();
  const supabase = await createClient();
  const files: { name: string; path: string; createdAt: string }[] = [];
  for (const folder of ["snapshots", "reconciliation"]) {
    const { data } = await supabase.storage.from("legacy-sources").list(folder, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    for (const item of data ?? []) {
      files.push({ name: item.name, path: `${folder}/${item.name}`, createdAt: item.created_at ?? "" });
    }
  }
  return <MigrationForms files={files} />;
}
