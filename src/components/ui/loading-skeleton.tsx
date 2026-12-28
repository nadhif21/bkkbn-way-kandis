function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

export function TableSkeleton({ rows = 8, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat data...</span>
      <Bone className="h-4 w-48" />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex gap-4 bg-teal-50 px-3 py-3">
          {Array.from({ length: columns }, (_, index) => (
            <Bone key={index} className="h-3 flex-1 bg-teal-100" />
          ))}
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="flex gap-4 px-3 py-3">
              {Array.from({ length: columns }, (_, column) => (
                <Bone
                  key={column}
                  className={`h-4 flex-1 ${column === 1 ? "max-w-none" : ""} ${row % 3 === 1 && column === 2 ? "opacity-60" : ""}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat laporan...</span>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <Bone className="h-5 w-56" />
            <Bone className="h-4 w-72" />
            <Bone className="h-3 w-80 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Bone className="h-9 w-24" />
            <Bone className="h-9 w-28" />
            <Bone className="h-9 w-28" />
          </div>
        </div>
      </div>
      <TableSkeleton rows={10} columns={8} />
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat formulir...</span>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="space-y-2">
            <Bone className="h-4 w-28" />
            <Bone className="h-10 w-full" />
          </div>
        ))}
      </div>
      <div className="flex gap-3 border-t border-slate-200 pt-4">
        <Bone className="h-10 w-32" />
        <Bone className="h-10 w-20" />
      </div>
    </div>
  );
}

const panel = "rounded-xl border border-[#c0c8c3] bg-white p-4 sm:p-5";

function PanelHeader() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-2">
        <Bone className="h-5 w-36" />
        <Bone className="h-4 w-56 max-w-full" />
      </div>
      <Bone className="h-9 w-32" />
    </div>
  );
}

function Rows({ rows, columns }: { rows: number; columns: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <div className="flex gap-4 bg-[#eff5ef] px-3 py-3">
        {Array.from({ length: columns }, (_, index) => (
          <Bone key={index} className="h-3 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex gap-4 px-3 py-3">
            {Array.from({ length: columns }, (_, column) => (
              <Bone key={column} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PeriodFilterSkeleton() {
  return (
    <div className="mb-4 flex items-end justify-between gap-3 rounded-xl border border-[#c0c8c3] bg-white p-4" aria-hidden="true">
      <div className="space-y-1">
        <Bone className="h-3 w-14" />
        <Bone className="h-9 w-40" />
      </div>
      <Bone className="hidden h-4 w-40 sm:block" />
    </div>
  );
}

export function PersonnelSkeleton({ kind = "cadre" }: { kind?: "cadre" | "team" }) {
  return (
    <div className={`${panel} space-y-4`} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat personel...</span>
      <PanelHeader />
      {kind === "cadre" ? <Bone className="h-9 w-full max-w-sm" /> : null}
      <Rows rows={kind === "cadre" ? 8 : 6} columns={kind === "cadre" ? 6 : 3} />
    </div>
  );
}

export function PeriodContentSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat periode...</span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Bone className="h-6 w-52" />
        <Bone className="h-4 w-36" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className={`${panel} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <Bone className="h-5 w-20" />
              <Bone className="h-9 w-16" />
            </div>
            <Bone className="h-5 w-44" />
            <Bone className="h-4 w-60 max-w-full" />
          </div>
        ))}
      </div>
      <div className={`${panel} space-y-4`}>
        <PanelHeader />
        <Bone className="h-9 w-full max-w-sm" />
        <Rows rows={6} columns={6} />
      </div>
      <div className={`${panel} space-y-4`}>
        <PanelHeader />
        <Rows rows={4} columns={3} />
      </div>
    </div>
  );
}

export function PeriodPanelSkeleton({ message }: { message?: string }) {
  return (
    <div className="space-y-5">
      {message ? (
        <p className="rounded-lg bg-[#eff5ef] px-4 py-3 text-sm font-medium text-[#134235]" role="status">{message}</p>
      ) : null}
      <div className={`${panel} space-y-3`} aria-hidden="true">
        <PanelHeader />
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {[0, 1].map((index) => (
            <div key={index} className="flex items-center justify-between gap-3 p-3">
              <div className="space-y-2">
                <Bone className="h-5 w-24" />
                <Bone className="h-3 w-64 max-w-full" />
              </div>
              <Bone className="hidden h-9 w-28 sm:block" />
            </div>
          ))}
        </div>
      </div>
      <PeriodContentSkeleton />
    </div>
  );
}

function SignatureCards({ count }: { count: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${panel} flex flex-col gap-3`}>
          <div className="space-y-2">
            <Bone className="h-3 w-20" />
            <Bone className="h-5 w-36" />
          </div>
          <Bone className="h-28 w-full" />
          <Bone className="h-9 w-20" />
        </div>
      ))}
    </div>
  );
}

export function SignatureSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat tanda tangan...</span>
      <div className="space-y-3">
        <Bone className="h-5 w-40" />
        <SignatureCards count={2} />
      </div>
      <div className="space-y-3">
        <Bone className="h-5 w-44" />
        <SignatureCards count={3} />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat dashboard...</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="rounded-xl border border-[#c0c8c3] bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <Bone className="h-4 w-28" />
              <Bone className="size-10" />
            </div>
            <Bone className="mt-3 h-10 w-24" />
            <Bone className="mt-2 h-3 w-40" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <Bone className="h-6 w-56 max-w-full" />
          <Bone className="mt-2 h-4 w-72 max-w-full" />
          <div className="mt-6 flex h-56 items-end gap-1.5 sm:gap-3">
            {[40, 65, 50, 80, 55, 70, 45, 60, 75, 50, 65, 35].map((height, index) => (
              <div key={index} className="flex-1 animate-pulse rounded-t-md bg-slate-200" style={{ height: `${height}%` }} />
            ))}
          </div>
        </div>
        <div className="space-y-4 rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <Bone className="h-6 w-44" />
          {Array.from({ length: 6 }, (_, index) => (
            <Bone key={index} className="h-6 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function DashboardPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-44 animate-pulse rounded-xl bg-[#134235]/20" aria-hidden="true" />
      <DashboardSkeleton />
    </div>
  );
}

export function PageSkeleton({ kind = "table" }: { kind?: "table" | "report" | "form" }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2" aria-hidden="true">
        <Bone className="h-4 w-36" />
        <Bone className="h-8 w-72 max-w-full" />
        <Bone className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2" aria-hidden="true">
        <Bone className="h-10 w-64" />
        <Bone className="h-10 w-48" />
        <Bone className="h-10 w-28" />
      </div>
      {kind === "report" ? <ReportSkeleton /> : kind === "form" ? <FormSkeleton /> : <TableSkeleton />}
    </div>
  );
}