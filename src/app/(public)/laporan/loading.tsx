import { PageSkeleton } from "@/components/ui/loading-skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <PageSkeleton kind="report" />
    </main>
  );
}
