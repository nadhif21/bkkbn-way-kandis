import { FormSkeleton } from "@/components/ui/loading-skeleton";
import { Suspense } from "react";
import { RecordEditor } from "@/components/admin/record-editor";
import { modules } from "@/lib/modules/definitions";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <CreateLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function CreateLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordEditor definition={modules["acceptors"]} recordId={null} searchParams={await searchParams} />;
}
