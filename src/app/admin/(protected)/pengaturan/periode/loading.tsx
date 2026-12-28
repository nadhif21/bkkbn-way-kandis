import { PeriodPanelSkeleton } from "@/components/ui/loading-skeleton";

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-56 animate-pulse rounded-md bg-slate-200" aria-hidden="true" />
      <PeriodPanelSkeleton />
    </div>
  );
}
