import { FormSkeleton } from "@/components/ui/loading-skeleton";
import { Suspense } from "react";
import { RecordEditor } from "@/components/admin/record-editor";
import { modules } from "@/lib/modules/definitions";

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <EditLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  return <RecordEditor definition={modules["tpk-teams"]} recordId={id} searchParams={await searchParams} />;
}