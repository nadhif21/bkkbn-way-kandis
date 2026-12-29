import Link from "next/link";
import { deleteRecord, restoreCadre } from "@/app/admin/(protected)/actions";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { ErrorNotice, Notice } from "@/components/admin/notice";
import { requireAdministrator } from "@/lib/auth/administrator";
import { MONTHS } from "@/lib/modules/definitions";
import { relationLabel } from "@/lib/modules/references";
import type { FieldDefinition, ModuleDefinition } from "@/lib/modules/types";
import { createClient } from "@/lib/supabase/server";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import { LoadingRegion } from "@/components/ui/loading-state";
import { PeriodSelect } from "@/components/admin/period-filter";
import { PeriodPersonnelPage } from "@/components/admin/period-personnel-page";
import { cadreInfo, familyPlacement, loadPeriodContext, loadPeriods, resolvePeriod } from "@/lib/periods/data";
import { monthLabel, periodModule, usesPeriod } from "@/lib/periods/modules";
import { isNewStructure, teamLabel } from "@/lib/periods/shared";
import { HighlightText } from "@/components/ui/highlight-text";

const PAGE_SIZE = 25;

export type ListSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function sanitizeSearch(value: string) {
  return value.replace(/[,()%*\\"'{}:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

function formatDate(value: unknown) {
  if (typeof value !== "string" || !value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

export function displayValue(record: Record<string, unknown>, field: FieldDefinition, limit = 80) {
  if (field.type === "reference") return relationLabel(record, field.name);
  const value = record[field.name];
  if (value === null || value === undefined || value === "") return "—";
  if (field.type === "boolean") return value ? "Ya" : "Tidak";
  if (field.type === "date") return formatDate(value);
  if (field.type === "month") return monthLabel(value);
  if (field.type === "select") {
    return field.options?.find((option) => option.value === value)?.label ?? String(value);
  }
  if (typeof value === "string" && Number.isFinite(limit) && value.length > limit) return `${value.slice(0, limit - 3)}...`;
  return String(value);
}

function buildQuery(path: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

type ModuleListProps = {
  definition: ModuleDefinition;
  searchParams: ListSearchParams;
  basePath?: string;
  fixedFilters?: Record<string, string>;
  createHref?: string;
  hideParentColumn?: string;
};

export async function ModuleList({
  definition: baseDefinition,
  searchParams,
  basePath,
  fixedFilters = {},
  createHref,
  hideParentColumn,
}: ModuleListProps) {
  await requireAdministrator();
  const supabase = await createClient();
  const periods = await loadPeriods(supabase);
  const period = periods ? resolvePeriod(periods, searchParams.tahun) : null;
  if (periods && period && !usesPeriod(baseDefinition.key)) {
    return (
      <PeriodPersonnelPage
        supabase={supabase}
        kind={baseDefinition.key === "cadres" ? "cadre" : "team"}
        path={baseDefinition.path}
        periods={periods.periods}
        period={period}
      />
    );
  }
  const definition = period ? periodModule(baseDefinition, period.structure) : baseDefinition;
  const listPath = basePath ?? definition.path;

  const q = sanitizeSearch(first(searchParams.q) ?? "");
  const page = Math.max(1, Number.parseInt(first(searchParams.halaman) ?? "1", 10) || 1);
  const showDeleted = definition.softDelete && first(searchParams.tampil) === "terhapus";
  const year = period ? String(period.year) : definition.key === "kb" ? first(searchParams.tahun) ?? "" : "";
  const parentValue = definition.parentFilter ? first(searchParams[definition.parentFilter.param]) ?? "" : "";

  const familyView = Boolean(period) && definition.key === "families";
  let query = supabase
    .from(familyView ? "period_family_view" : definition.table)
    .select(familyView ? "*" : definition.select, { count: "exact" });

  if (definition.softDelete) {
    query = showDeleted ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  }

  if (q) {
    const columns = definition.fields.filter((field) => field.searchable).map((field) => field.name);
    if (familyView) columns.push("area_label", "cadre_name");
    const conditions = columns.map((column) => `${column}.ilike.%${q}%`);
    if (period && definition.key === "tpk" && isNewStructure(period.structure)) {
      const { data: matches } = await supabase
        .from("period_teams")
        .select("team_id")
        .eq("period_year", period.year)
        .ilike("team_number", `%${q}%`);
      if (matches && matches.length > 0) conditions.push(`team_id.in.(${matches.map((item) => item.team_id).join(",")})`);
    }
    if (conditions.length > 0) {
      query = query.or(conditions.join(","));
    }
  }

  if (period) {
    if (definition.key === "kb") query = query.eq("report_year", period.year);
    if (definition.key === "acceptors" || definition.key === "families") query = query.eq("period_year", period.year);
    if (definition.key === "tpk") {
      query = query.gte("reporting_date", `${period.year}-01-01`).lte("reporting_date", `${period.year}-12-31`);
    }
  } else if (year && /^\d{4}$/.test(year)) {
    query = query.eq("report_year", Number(year));
  }

  if (definition.parentFilter && parentValue) {
    query = query.eq(definition.parentFilter.column, parentValue);
  }

  for (const [column, value] of Object.entries(fixedFilters)) {
    query = query.eq(column, value);
  }

  for (const order of definition.orderBy) {
    query = query.order(order.column, { ascending: order.ascending });
  }
  query = query.order("id", { ascending: true });

  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const kbByFamily = new Map<string, string>();
  if (period && rows.length > 0) {
    const context = await loadPeriodContext(supabase, period.year);
    if (definition.key === "acceptors" || definition.key === "tpk") {
      for (const row of rows) {
        row.cadre = cadreInfo(context, row.cadre_id);
        if (definition.key === "tpk") {
          const team = context.teamById.get(String(row.team_id));
          if (team) row.team = { team_number: team.team_number, label: teamLabel(context.structure, team.team_number) };
        }
      }
    }
    if (definition.key === "kb") {
      const { data: placements } = await supabase
        .from("period_families")
        .select("family_id, area_id")
        .eq("period_year", period.year)
        .in("family_id", rows.map((row) => String(row.family_id)));
      const areaOf = new Map((placements ?? []).map((item) => [String(item.family_id), item.area_id as string | null]));
      for (const row of rows) {
        const family = (Array.isArray(row.family) ? row.family[0] : row.family) as Record<string, unknown> | null;
        if (family) row.family = { ...family, ...familyPlacement(context, areaOf.get(String(row.family_id))) };
      }
    }
    if (definition.key === "families") {
      const { data: kbRows } = await supabase
        .from("sub_kb_records")
        .select("id, family_id")
        .eq("report_year", period.year)
        .in("family_id", rows.map((row) => String(row.id)));
      for (const item of kbRows ?? []) kbByFamily.set(String(item.family_id), String(item.id));
    }
  }
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const listColumns = definition.fields.filter(
    (field) => field.list && field.name !== hideParentColumn,
  );
  const monthColumns = new Set(MONTHS.map((month) => month.column));

  const currentParams: Record<string, string | undefined> = {
    q: q || undefined,
    tahun: year || undefined,
    tampil: showDeleted ? "terhapus" : undefined,
    halaman: page > 1 ? String(page) : undefined,
    ...(definition.parentFilter && parentValue ? { [definition.parentFilter.param]: parentValue } : {}),
  };
  const returnTo = buildQuery(listPath, currentParams);
  const addHref =
    createHref ??
    buildQuery(`${definition.path}/baru`, {
      kembali: returnTo,
      tahun: period ? year : undefined,
      ...(definition.parentFilter && parentValue ? { [definition.parentFilter.param]: parentValue } : {}),
    });

  const detailBase: string | null = null;

  return (
    <section>
      <Notice code={searchParams.pesan} />
      {error ? <ErrorNotice message={describeDatabaseError(error)} /> : null}

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#c0c8c3] bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <RealtimeFilterForm action={listPath} className="flex flex-wrap items-end gap-2" role="search">
          {definition.parentFilter && parentValue ? (
            <input type="hidden" name={definition.parentFilter.param} value={parentValue} />
          ) : null}
          {showDeleted ? <input type="hidden" name="tampil" value="terhapus" /> : null}
          <div>
            <label htmlFor={`search-${definition.key}`} className="mb-1 block text-xs font-medium text-muted-foreground">
              Pencarian
            </label>
            <input
              id={`search-${definition.key}`}
              name="q"
              defaultValue={q}
              placeholder="Cari data"
              className="h-9 w-full min-w-56 rounded-lg border border-input bg-background px-3 text-sm"
            />
          </div>
          {periods && period ? (
            <PeriodSelect periods={periods.periods} value={period.year} />
          ) : definition.key === "kb" ? (
            <div>
              <label htmlFor="filter-year" className="mb-1 block text-xs font-medium text-muted-foreground">
                Tahun
              </label>
              <input
                id="filter-year"
                name="tahun"
                defaultValue={year}
                inputMode="numeric"
                pattern="\d{4}"
                placeholder="Semua"
                className="h-9 w-28 rounded-lg border border-input bg-background px-3 text-sm"
              />
            </div>
          ) : null}
          {q || (year && !period) ? (
            <Link href={buildQuery(listPath, { tampil: currentParams.tampil, tahun: period ? year : undefined, ...(definition.parentFilter && parentValue ? { [definition.parentFilter.param]: parentValue } : {}) })} className="inline-flex h-9 items-center px-2 text-sm text-muted-foreground hover:text-foreground">
              Reset
            </Link>
          ) : null}
        </RealtimeFilterForm>

        {definition.key !== "kb" ? (
          <div className="flex flex-wrap items-center gap-2">
            {definition.softDelete ? (
              <Link
                href={showDeleted ? definition.path : `${definition.path}?tampil=terhapus`}
                className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-muted"
              >
                {showDeleted ? "Lihat data aktif" : "Lihat data terhapus"}
              </Link>
            ) : null}
            {!showDeleted ? (
              <Link
                href={addHref}
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85"
              >
                Tambah {definition.singular}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      <LoadingRegion>
      <p className="mb-2 text-sm text-muted-foreground">
        {total.toLocaleString("id-ID")} data{q ? ` ditemukan untuk “${q}”` : ""}
      </p>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="data-table w-full min-w-[720px] text-left text-sm">
          <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">No</th>
              {listColumns.map((field) => (
                <th
                  key={field.name}
                  scope="col"
                  className={`px-3 py-2 font-medium ${monthColumns.has(field.name) ? "text-center" : ""}`}
                  title={field.label}
                >
                  {monthColumns.has(field.name)
                    ? MONTHS.find((month) => month.column === field.name)?.short
                    : field.label}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={listColumns.length + 2} className="px-3 py-10 text-center text-muted-foreground">
                  {error ? "Data tidak dapat dimuat." : "Belum ada data untuk ditampilkan."}
                </td>
              </tr>
            ) : (
              rows.map((row, index) => {
                const id = String(row.id);
                const editHref = buildQuery(`${definition.path}/${id}/ubah`, { kembali: returnTo, tahun: period ? year : undefined });
                const kbId = kbByFamily.get(id);
                const kbReturn = period ? `/admin/sub/kesertaan-kb?tahun=${year}` : "/admin/sub/kesertaan-kb";
                const kbHref = kbId
                  ? buildQuery(`/admin/sub/kesertaan-kb/${kbId}/ubah`, { kembali: kbReturn, tahun: year })
                  : buildQuery("/admin/sub/kesertaan-kb/baru", { family_id: id, kembali: kbReturn, tahun: period ? year : undefined });
                const cellText = (field: FieldDefinition) => displayValue(row, field, q ? Number.POSITIVE_INFINITY : 80);
                return (
                  <tr key={id} className="align-top hover:bg-muted/30">
                    <td className="px-3 py-2 text-muted-foreground">{from + index + 1}</td>
                    {listColumns.map((field) => {
                      const text = cellText(field);
                      return (
                      <td
                        key={field.name}
                        className={`px-3 py-2 ${monthColumns.has(field.name) ? "text-center font-mono" : ""} ${field.name === "nik" || field.type === "date" ? "font-mono text-[13px]" : ""}`}
                      >
                        {monthColumns.has(field.name) && text !== "—" && text !== "" ? (
                          <span className="inline-flex min-w-8 items-center justify-center rounded-sm bg-[#dce4df] px-1.5 py-0.5 font-mono text-xs font-medium text-[#134235]">
                            <HighlightText text={text} query={q} />
                          </span>
                        ) : (
                          <HighlightText text={text} query={q} />
                        )}
                      </td>
                      );
                    })}
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {detailBase ? (
                          <Link href={`${detailBase}/${id}`} className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium hover:bg-muted">
                            Detail
                          </Link>
                        ) : null}
                        {definition.key === "families" ? (
                          <Link
                            href={kbHref}
                            className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium hover:bg-muted"
                          >
                            Kesertaan KB
                          </Link>
                        ) : null}
                        {showDeleted ? (
                          <ConfirmAction
                            action={restoreCadre.bind(null, id)}
                            label="Pulihkan"
                            confirmMessage="Pulihkan kader ini?"
                            returnTo={returnTo}
                            tone="neutral"
                            compact
                          />
                        ) : (
                          <>
                            <Link href={editHref} className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium hover:bg-muted">
                              Ubah
                            </Link>
                            <ConfirmAction
                              action={deleteRecord.bind(null, definition.key, id)}
                              label="Hapus"
                              confirmMessage={
                                definition.softDelete
                                  ? "Hapus kader ini secara lunak?"
                                  : period && definition.key === "families"
                                    ? "Hapus data keluarga ini secara permanen dari semua periode?"
                                    : `Hapus ${definition.singular} ini secara permanen?`
                              }
                              returnTo={returnTo}
                              compact
                            />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <nav aria-label="Navigasi halaman" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={buildQuery(listPath, { ...currentParams, halaman: String(page - 1) })} className="rounded-lg border border-border px-3 py-1.5 hover:bg-muted">
              Sebelumnya
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Halaman {page} dari {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={buildQuery(listPath, { ...currentParams, halaman: String(page + 1) })} className="rounded-lg border border-border px-3 py-1.5 hover:bg-muted">
              Berikutnya
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      </LoadingRegion>
    </section>
  );
}
