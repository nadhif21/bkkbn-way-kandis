import Link from "next/link";
import { Suspense } from "react";
import { ModuleList, type ListSearchParams } from "@/components/admin/module-list";
import type { ModuleDefinition } from "@/lib/modules/types";
import { PageSkeleton, PeriodFilterSkeleton, PersonnelSkeleton } from "@/components/ui/loading-skeleton";

function ListSkeleton({ moduleKey }: { moduleKey: ModuleDefinition["key"] }) {
  if (moduleKey === "cadres" || moduleKey === "tpk-teams") {
    return (
      <>
        <PeriodFilterSkeleton />
        <PersonnelSkeleton kind={moduleKey === "cadres" ? "cadre" : "team"} />
      </>
    );
  }
  return <PageSkeleton />;
}

export function ModuleHeader({
  definition,
  children,
}: {
  definition: Pick<ModuleDefinition, "title" | "description">;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{definition.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{definition.description}</p>
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function ModuleListPage({
  definition,
  searchParams,
  actions,
}: {
  definition: ModuleDefinition;
  searchParams: Promise<ListSearchParams>;
  actions?: React.ReactNode;
}) {
  return (
    <>
      <ModuleHeader definition={definition}>{actions}</ModuleHeader>
      <Suspense fallback={<ListSkeleton moduleKey={definition.key} />}>
        <ModuleListLoader definition={definition} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ModuleListLoader({
  definition,
  searchParams,
}: {
  definition: ModuleDefinition;
  searchParams: Promise<ListSearchParams>;
}) {
  const params = await searchParams;
  return <ModuleList definition={definition} searchParams={params} />;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted">
      {children}
    </Link>
  );
}
