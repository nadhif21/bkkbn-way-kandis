import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ErrorNotice } from "@/components/admin/notice";
import { DashboardPageSkeleton } from "@/components/ui/loading-skeleton";
import { requireAdministrator } from "@/lib/auth/administrator";
import { KB_CODE_NAMES, MONTHS, REASONS_NOT_KB, modules } from "@/lib/modules/definitions";
import { createClient } from "@/lib/supabase/server";
import { describeDatabaseError } from "@/lib/supabase/errors";
import { loadPeriods, resolvePeriod } from "@/lib/periods/data";
import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import { LoadingRegion } from "@/components/ui/loading-state";

export const metadata: Metadata = {
  title: "Dashboard | BKKBN Way Kandis",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 1000;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Row = Record<string, unknown>;

const monthColumns = MONTHS.map((month) => month.column);

const methodColors: Record<string, string> = {
  I: "#134235",
  OW: "#2d5a4c",
  OP: "#006c48",
  IP: "#205774",
  S: "#97472e",
  P: "#9b4500",
  K: "#003f5a",
};

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Suspense fallback={<DashboardPageSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function fetchAll(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  scope?: { column: string; year: number } | { dateColumn: string; year: number },
) {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(table).select(columns);
    if (scope && "column" in scope) query = query.eq(scope.column, scope.year);
    if (scope && "dateColumn" in scope) {
      query = query.gte(scope.dateColumn, `${scope.year}-01-01`).lte(scope.dateColumn, `${scope.year}-12-31`);
    }
    const { data, error } = await query.order("id").range(from, from + PAGE_SIZE - 1);
    if (error) return { rows, error };
    rows.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE_SIZE) return { rows, error: null };
  }
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function number(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function format(value: number) {
  return value.toLocaleString("id-ID");
}

function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function relation(value: unknown) {
  const item = Array.isArray(value) ? value[0] : value;
  return item && typeof item === "object" ? (item as Row) : null;
}

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  await requireAdministrator();
  const params = await searchParams;
  const supabase = await createClient();
  const periods = await loadPeriods(supabase);
  const REPORT_YEAR = periods ? resolvePeriod(periods, params.tahun).year : 2026;
  const byPeriod = periods ? { column: "period_year", year: REPORT_YEAR } : undefined;
  const link = (path: string) => (periods ? `${path}?tahun=${REPORT_YEAR}` : path);

  let archiveQuery = supabase
    .from("report_archives")
    .select("id, title, report_type, report_year, generated_at", { count: "exact" });
  if (periods) archiveQuery = archiveQuery.eq("report_year", REPORT_YEAR);

  const [families, kb, acceptors, tpk, cadres, teams, archives] = await Promise.all([
    periods
      ? fetchAll(supabase, "period_family_view", "id, cadre_id, is_pus, cadre_name", byPeriod)
      : fetchAll(supabase, "sub_family_records", "id, cadre_id, is_pus, cadres(name)"),
    fetchAll(
      supabase,
      "sub_kb_records",
      "id, family_id, report_year, pus_age_group, reason_not_kb, jan, feb, mar, apr, mei, jun, jul, ags, sep, okt, nov, des",
      { column: "report_year", year: REPORT_YEAR },
    ),
    fetchAll(supabase, "acceptors", "id, contraceptive_method", byPeriod),
    fetchAll(
      supabase,
      "tpk_assistance_records",
      "id, team_id, reporting_date, target_count, at_risk_count, assisted_count, tpk_teams(team_number)",
      periods ? { dateColumn: "reporting_date", year: REPORT_YEAR } : undefined,
    ),
    periods
      ? fetchAll(supabase, "period_cadres", "id, cadre_id, name", byPeriod)
      : fetchAll(supabase, "cadres", "id, name, is_active, deleted_at"),
    periods
      ? fetchAll(supabase, "period_teams", "id, team_id, team_number", byPeriod)
      : fetchAll(supabase, "tpk_teams", "id, team_number, is_active"),
    archiveQuery.order("generated_at", { ascending: false }).limit(5),
  ]);

  if (periods) {
    for (const row of families.rows) row.cadres = { name: row.cadre_name };
    for (const row of cadres.rows) row.is_active = true;
    const teamNumbers = new Map(teams.rows.map((row) => [String(row.team_id), row.team_number]));
    for (const row of teams.rows) row.is_active = true;
    for (const row of tpk.rows) row.tpk_teams = { team_number: teamNumbers.get(String(row.team_id)) };
  }

  const errors = [families.error, kb.error, acceptors.error, tpk.error, cadres.error, teams.error, archives.error].filter(Boolean);
  const firstError = errors[0];

  const activeCadres = cadres.rows.filter((row) => row.is_active && !row.deleted_at);
  const kbRows = kb.rows.filter((row) => Number(row.report_year) === REPORT_YEAR);
  const monthly = monthColumns.map((column, index) => {
    const filled = kbRows.filter((row) => text(row[column]));
    return {
      column,
      label: MONTHS[index].short,
      name: MONTHS[index].label,
      count: filled.length,
    };
  });
  const latestIndex = [...monthly].map((item, index) => ({ item, index })).reverse().find(({ item }) => item.count > 0)?.index ?? 11;
  const latestMonth = monthly[latestIndex];

  const participated = kbRows.filter((row) => monthColumns.some((column) => text(row[column])));
  const withoutKb = kbRows.length - participated.length;

  const methodCounts = new Map<string, number>();
  for (const row of kbRows) {
    let latestCode = "";
    for (const column of monthColumns) {
      const code = text(row[column]);
      if (code) latestCode = code;
    }
    if (latestCode) methodCounts.set(latestCode, (methodCounts.get(latestCode) ?? 0) + 1);
  }
  const methods = Object.keys(KB_CODE_NAMES)
    .map((code) => ({ code, name: KB_CODE_NAMES[code], count: methodCounts.get(code) ?? 0 }))
    .sort((a, b) => b.count - a.count);

  const reasonCounts = REASONS_NOT_KB.map((reason) => ({
    ...reason,
    count: kbRows.filter((row) => text(row.reason_not_kb) === reason.value).length,
  }));
  const reasonTotal = reasonCounts.reduce((sum, item) => sum + item.count, 0);

  const ageCounts = new Map<string, number>();
  for (const row of kbRows) {
    const group = text(row.pus_age_group) || "Belum diisi";
    ageCounts.set(group, (ageCounts.get(group) ?? 0) + 1);
  }
  const ages = [...ageCounts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);

  const familyById = new Map(families.rows.map((row) => [String(row.id), row]));
  const cadreStats = new Map<string, { name: string; families: number; participating: number }>();
  for (const family of families.rows) {
    const cadre = relation(family.cadres);
    const key = family.cadre_id ? String(family.cadre_id) : "none";
    const current = cadreStats.get(key) ?? { name: text(cadre?.name) || "Tanpa kader", families: 0, participating: 0 };
    current.families += 1;
    cadreStats.set(key, current);
  }
  for (const row of participated) {
    const family = familyById.get(String(row.family_id));
    const key = family?.cadre_id ? String(family.cadre_id) : "none";
    const current = cadreStats.get(key);
    if (current) current.participating += 1;
  }
  const cadreRows = [...cadreStats.values()].sort((a, b) => b.families - a.families);

  const acceptorMethods = new Map<string, number>();
  for (const row of acceptors.rows) {
    const method = text(row.contraceptive_method) || "Belum diisi";
    acceptorMethods.set(method, (acceptorMethods.get(method) ?? 0) + 1);
  }
  const acceptorRows = [...acceptorMethods.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 7);

  const tpkTotals = tpk.rows.reduce<{ target: number; risk: number; assisted: number }>(
    (sum, row) => ({
      target: sum.target + number(row.target_count),
      risk: sum.risk + number(row.at_risk_count),
      assisted: sum.assisted + number(row.assisted_count),
    }),
    { target: 0, risk: 0, assisted: 0 },
  );
  const teamStats = new Map<string, { name: string; records: number; target: number; assisted: number }>();
  for (const row of tpk.rows) {
    const team = relation(row.tpk_teams);
    const key = String(row.team_id);
    const current = teamStats.get(key) ?? {
      name: team?.team_number ? `Tim ${text(team.team_number)}` : "Tanpa tim",
      records: 0,
      target: 0,
      assisted: 0,
    };
    current.records += 1;
    current.target += number(row.target_count);
    current.assisted += number(row.assisted_count);
    teamStats.set(key, current);
  }
  const teamRows = [...teamStats.values()].sort((a, b) => a.name.localeCompare(b.name, "id", { numeric: true }));

  const pusCount = families.rows.filter((row) => row.is_pus !== false).length;
  const maxMonthly = Math.max(1, ...monthly.map((item) => item.count));
  const maxMethod = Math.max(1, ...methods.map((item) => item.count));
  const participation = percent(participated.length, kbRows.length);
  const kpis = [
    { label: "Keluarga / PUS", value: families.rows.length, detail: `${format(pusCount)} tercatat sebagai PUS`, href: modules.families.path, icon: "family_restroom", tone: "bg-[#eff5ef] text-[#134235]" },
    { label: "Kesertaan KB", value: participated.length, detail: `${participation.toLocaleString("id-ID")}% dari ${format(kbRows.length)} catatan tahun ${REPORT_YEAR}`, href: modules.kb.path, icon: "favorite", tone: "bg-[#d7f8e7] text-[#006c48]" },
    { label: "Belum tercatat ber-KB", value: withoutKb, detail: `Catatan ${REPORT_YEAR} tanpa kode KB bulanan`, href: modules.kb.path, icon: "pending_actions", tone: "bg-[#ffdbca] text-[#9b4500]" },
    { label: "Akseptor KB", value: acceptors.rows.length, detail: "Data akseptor Sub PPKBD", href: modules.acceptors.path, icon: "health_and_safety", tone: "bg-[#fe997a]/35 text-[#772f18]" },
    { label: "Pendampingan TPK", value: tpk.rows.length, detail: `${format(tpkTotals.assisted)} sasaran mendapat pendampingan`, href: modules.tpk.path, icon: "volunteer_activism", tone: "bg-[#9acced]/35 text-[#003f5a]" },
    { label: "Kader aktif", value: activeCadres.length, detail: `${format(teams.rows.filter((row) => row.is_active).length)} tim TPK aktif`, href: modules.cadres.path, icon: "badge", tone: "bg-[#dce4df] text-[#134235]" },
  ];

  return (
    <div className="space-y-6">
      {firstError ? <ErrorNotice message={describeDatabaseError(firstError)} /> : null}

      <section className="relative overflow-hidden rounded-xl bg-[#134235] px-6 py-6 text-white sm:px-8">
        <div className="absolute -right-10 -top-16 size-56 rounded-full bg-[#2d5a4c]" aria-hidden="true" />
        <div className="absolute -bottom-20 right-28 size-44 rounded-full bg-[#205774]/60" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#a0cfbe]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">insights</span>
              Ringkasan pendataan {REPORT_YEAR}
            </p>
            <h1 className="mt-3 font-heading text-[28px] leading-9 font-bold tracking-[-0.25px] sm:text-[32px] sm:leading-10">Dashboard</h1>
            <p className="mt-2 max-w-2xl text-sm leading-5 text-[#dce4df]">
              Gambaran keluarga, kesertaan KB bulanan, akseptor, dan pendampingan TPK di Kelurahan Way Kandis.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {periods ? (
              <RealtimeFilterForm action="/admin/dashboard">
                <label htmlFor="dashboard-period" className="mb-1 block text-xs font-medium text-[#dce4df]">Periode</label>
                <select
                  key={REPORT_YEAR}
                  id="dashboard-period"
                  name="tahun"
                  defaultValue={String(REPORT_YEAR)}
                  className="h-10 min-w-36 rounded-lg border border-white/40 bg-white px-3 text-sm font-semibold text-[#134235]"
                >
                  {periods.periods.map((period) => (
                    <option key={period.year} value={period.year}>
                      {period.year}{period.is_active ? " (aktif)" : ""}
                    </option>
                  ))}
                </select>
              </RealtimeFilterForm>
            ) : null}
            <Link href={link("/admin/sub/kesertaan-kb")} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-[#134235] hover:bg-[#eff5ef]">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_month</span>
              Kesertaan KB
            </Link>
            <Link href={link("/admin/laporan")} className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/40 px-4 text-sm font-semibold text-white hover:bg-white/10">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">description</span>
              Buka Laporan
            </Link>
          </div>
        </div>
      </section>

      <LoadingRegion variant="dashboard">
      <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Ringkasan jumlah data">
        {kpis.map((item, index) => (
          <Link
            key={item.label}
            href={link(item.href)}
            className="dashboard-rise group rounded-xl border border-[#c0c8c3] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#2d5a4c]"
            style={{ animationDelay: `${index * 50}ms` }}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-[#404945]">{item.label}</p>
              <span className={`flex size-10 items-center justify-center rounded-lg ${item.tone}`}>
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{item.icon}</span>
              </span>
            </div>
            <p className="mt-3 font-heading text-[32px] leading-10 font-bold tabular-nums text-[#161d19]">{format(item.value)}</p>
            <p className="mt-1 text-xs text-[#404945]">{item.detail}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl font-semibold text-[#161d19]">Kesertaan KB per Bulan</h2>
              <p className="mt-1 text-sm text-[#404945]">Jumlah keluarga yang memiliki kode KB pada setiap bulan tahun {REPORT_YEAR}.</p>
            </div>
            <span className="rounded-sm bg-[#eff5ef] px-2.5 py-1 text-xs font-semibold text-[#134235]">
              {latestMonth.name}: <span className="font-mono">{format(latestMonth.count)}</span>
            </span>
          </div>
          <div className="mt-6 flex h-56 items-end gap-1.5 sm:gap-3" role="img" aria-label={monthly.map((item) => `${item.name}: ${item.count}`).join(", ")}>
            {monthly.map((item, index) => {
              const height = item.count === 0 ? 2 : Math.max(6, (item.count / maxMonthly) * 100);
              const current = index === latestIndex && item.count > 0;
              return (
                <div key={item.column} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#404945]">{format(item.count)}</span>
                  <div
                    className={`dashboard-bar w-full max-w-10 rounded-t-md ${current ? "bg-[#97472e]" : "bg-[#2d5a4c]"}`}
                    style={{ height: `${height}%`, animationDelay: `${index * 40}ms` }}
                    title={`${item.name}: ${format(item.count)}`}
                  />
                  <span className={`text-xs ${current ? "font-semibold text-[#97472e]" : "text-[#404945]"}`}>{item.label}</span>
                </div>
              );
            })}
          </div>
        </article>

        <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <h2 className="font-heading text-xl font-semibold text-[#161d19]">Cakupan Kesertaan KB</h2>
          <p className="mt-1 text-sm text-[#404945]">Keluarga dengan minimal satu kode KB pada tahun {REPORT_YEAR}.</p>
          <div className="mt-6 flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
            <div
              className="relative grid size-40 shrink-0 place-items-center rounded-full"
              style={{ background: `conic-gradient(#006c48 0 ${participation}%, #ffdbca ${participation}% 100%)` }}
              role="img"
              aria-label={`Cakupan kesertaan KB ${participation.toLocaleString("id-ID")} persen`}
            >
              <div className="grid size-28 place-items-center rounded-full bg-white text-center">
                <div>
                  <p className="font-heading text-3xl font-bold tabular-nums text-[#134235]">{participation.toLocaleString("id-ID")}%</p>
                  <p className="text-xs text-[#404945]">ber-KB</p>
                </div>
              </div>
            </div>
            <ul className="w-full space-y-3 text-sm">
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-[#404945]"><span className="size-2.5 rounded-full bg-[#006c48]" />Ber-KB</span>
                <span className="font-mono font-medium tabular-nums">{format(participated.length)}</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-[#404945]"><span className="size-2.5 rounded-full bg-[#ffdbca]" />Belum tercatat ber-KB</span>
                <span className="font-mono font-medium tabular-nums">{format(withoutKb)}</span>
              </li>
              <li className="flex items-center justify-between gap-3 border-t border-[#c0c8c3] pt-3">
                <span className="text-[#404945]">Catatan tahun {REPORT_YEAR}</span>
                <span className="font-mono font-medium tabular-nums">{format(kbRows.length)}</span>
              </li>
            </ul>
          </div>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <h2 className="font-heading text-xl font-semibold">Metode KB Terakhir</h2>
          <p className="mt-1 text-sm text-[#404945]">Berdasarkan kode KB terakhir yang tercatat pada setiap keluarga.</p>
          <ul className="mt-5 space-y-3">
            {methods.map((item) => (
              <li key={item.code}>
                <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                  <span><span className="font-mono font-medium text-[#134235]">{item.code}</span> · {item.name}</span>
                  <span className="font-mono tabular-nums">{format(item.count)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#eff5ef]">
                  <div className="dashboard-bar-x h-full rounded-full" style={{ width: `${(item.count / maxMethod) * 100}%`, background: methodColors[item.code] }} />
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <h2 className="font-heading text-xl font-semibold">Alasan Tidak KB</h2>
          <p className="mt-1 text-sm text-[#404945]">{format(reasonTotal)} catatan memiliki alasan tidak KB.</p>
          <ul className="mt-5 space-y-3">
            {reasonCounts.map((item) => (
              <li key={item.value} className="flex items-center justify-between gap-3 rounded-lg bg-[#f4fbf5] px-3 py-2.5 text-sm">
                <span>{item.label}</span>
                <span className="rounded-sm bg-[#ffdbca] px-2 py-0.5 font-mono text-xs font-medium text-[#331200]">{format(item.count)}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 font-heading text-base font-semibold">Kelompok Umur PUS</h3>
          <ul className="mt-3 space-y-2">
            {ages.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-[#404945]">{item.label}</span>
                <span className="font-mono tabular-nums">{format(item.count)}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
          <h2 className="font-heading text-xl font-semibold">Metode Akseptor KB</h2>
          <p className="mt-1 text-sm text-[#404945]">Sebaran metode kontrasepsi pada {format(acceptors.rows.length)} akseptor.</p>
          {acceptorRows.length === 0 ? (
            <p className="mt-5 text-sm text-[#404945]">Belum ada data akseptor.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {acceptorRows.map((item) => {
                const share = percent(item.count, acceptors.rows.length);
                return (
                  <li key={item.label}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                      <span className="truncate">{item.label}</span>
                      <span className="font-mono tabular-nums">{format(item.count)} · {share.toLocaleString("id-ID")}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#eff5ef]">
                      <div className="dashboard-bar-x h-full rounded-full bg-[#97472e]" style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <article className="rounded-xl border border-[#c0c8c3] bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-[#c0c8c3] px-5 py-4">
            <div>
              <h2 className="font-heading text-xl font-semibold">Data per Kader</h2>
              <p className="mt-1 text-sm text-[#404945]">Jumlah keluarga dan keluarga yang tercatat ber-KB.</p>
            </div>
            <Link href={link("/admin/master/kader")} className="text-sm font-semibold text-[#134235] hover:underline">Kelola kader</Link>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[#eff5ef] text-xs uppercase tracking-wide text-[#404945]">
                <tr>
                  <th className="px-5 py-2 font-medium">Kader</th>
                  <th className="px-3 py-2 text-right font-medium">Keluarga</th>
                  <th className="px-3 py-2 text-right font-medium">Ber-KB</th>
                  <th className="w-36 px-5 py-2 font-medium">Cakupan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9f0e9]">
                {cadreRows.map((item) => {
                  const share = percent(item.participating, item.families);
                  return (
                    <tr key={item.name} className="hover:bg-[#eff5ef]">
                      <td className="px-5 py-2.5 font-medium">{item.name}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{format(item.families)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{format(item.participating)}</td>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#eff5ef]">
                            <div className="h-full rounded-full bg-[#2d5a4c]" style={{ width: `${share}%` }} />
                          </div>
                          <span className="w-12 text-right font-mono text-xs tabular-nums">{share.toLocaleString("id-ID")}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        <div className="space-y-6">
          <article className="rounded-xl border border-[#c0c8c3] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-xl font-semibold">Pendampingan TPK</h2>
              <Link href={link("/admin/tpk")} className="text-sm font-semibold text-[#003f5a] hover:underline">Lihat data</Link>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Sasaran", value: tpkTotals.target },
                { label: "Berisiko", value: tpkTotals.risk },
                { label: "Didampingi", value: tpkTotals.assisted },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-[#eff5ef] px-3 py-3">
                  <p className="text-xs text-[#404945]">{item.label}</p>
                  <p className="mt-1 font-heading text-xl font-bold tabular-nums text-[#003f5a]">{format(item.value)}</p>
                </div>
              ))}
            </div>
            <ul className="mt-4 divide-y divide-[#e9f0e9]">
              {teamRows.map((item) => (
                <li key={item.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{item.name}</span>
                  <span className="font-mono text-xs tabular-nums text-[#404945]">
                    {format(item.assisted)} / {format(item.target)} didampingi
                  </span>
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-xl border border-[#c0c8c3] bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-[#c0c8c3] px-5 py-4">
              <div>
                <h2 className="font-heading text-xl font-semibold">Arsip Laporan</h2>
                <p className="mt-1 text-sm text-[#404945]">{format(archives.count ?? 0)} arsip tersimpan</p>
              </div>
              <Link href="/admin/arsip-laporan" className="text-sm font-semibold text-[#003f5a] hover:underline">Lihat semua</Link>
            </div>
            {archives.data && archives.data.length > 0 ? (
              <ul className="divide-y divide-[#e9f0e9]">
                {archives.data.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="material-symbols-outlined text-[#003f5a]" aria-hidden="true">picture_as_pdf</span>
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    <time className="font-mono text-xs text-[#404945]" dateTime={item.generated_at}>
                      {new Date(item.generated_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-[#404945]">Belum ada arsip laporan.</p>
            )}
          </article>
        </div>
      </section>
      </div>
      </LoadingRegion>
    </div>
  );
}
