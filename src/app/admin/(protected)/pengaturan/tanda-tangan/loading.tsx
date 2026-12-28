import { PeriodFilterSkeleton, SignatureSkeleton } from "@/components/ui/loading-skeleton";

export default function Loading() {
  return (
    <>
      <div className="mb-6 h-8 w-64 max-w-full animate-pulse rounded-md bg-slate-200" aria-hidden="true" />
      <PeriodFilterSkeleton />
      <SignatureSkeleton />
    </>
  );
}
