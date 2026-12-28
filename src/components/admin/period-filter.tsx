import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import type { Period } from "@/lib/periods/shared";

export function PeriodSelect({
  periods,
  value,
  id = "filter-period",
}: {
  periods: Period[];
  value: number;
  id?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">
        Periode
      </label>
      <select
        key={value}
        id={id}
        name="tahun"
        defaultValue={String(value)}
        className="h-9 min-w-40 rounded-lg border border-input bg-background px-3 text-sm"
      >
        {periods.map((period) => (
          <option key={period.year} value={period.year}>
            {period.year}
            {period.is_active ? " (aktif)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PeriodFilterBar({
  action,
  periods,
  period,
  children,
}: {
  action: string;
  periods: Period[];
  period: Period;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#c0c8c3] bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
      <RealtimeFilterForm action={action} className="flex flex-wrap items-end gap-2">
        <PeriodSelect periods={periods} value={period.year} />
      </RealtimeFilterForm>
      {children}
    </div>
  );
}
