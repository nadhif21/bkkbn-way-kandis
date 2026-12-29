import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPeriods } from "@/lib/periods/data";
import { periodTerms, type PeriodStructure } from "@/lib/periods/shared";
import { MONTH_NAMES, reportTypeLabel, type ReportDocument, type ReportFilters } from "./types";

function tpkMonthLabel(filters: Pick<ReportFilters, "month" | "monthFrom" | "monthTo">) {
  if (filters.monthFrom && filters.monthTo) {
    return `${MONTH_NAMES[filters.monthFrom - 1]} - ${MONTH_NAMES[filters.monthTo - 1]}`;
  }
  if (filters.month) return MONTH_NAMES[filters.month - 1];
  return "";
}

export function safeDownloadName(title: string, extension: string) {
  const safe = title.replace(/[^a-zA-Z0-9-_ ]/g, "").replace(/\s+/g, " ").trim() || "laporan";
  return `${safe}.${extension}`;
}

export function contentDisposition(disposition: "attachment" | "inline", fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function defaultReportTitle(
  filters: ReportFilters,
  options: {
    cadreName?: string;
    teamName?: string;
    period: string;
    ppkbdMonthLabel?: string;
    structure?: PeriodStructure;
  },
) {
  const terms = periodTerms(options.structure);
  if (filters.type === "kesertaan-kb") {
    if (!filters.cadreId) {
      const parts = [`Laporan ${terms.leader}`];
      if (options.ppkbdMonthLabel) parts.push(options.ppkbdMonthLabel);
      parts.push(String(filters.year));
      return parts.join(" ");
    }
    return `Laporan ${terms.cadreGroup} ${options.cadreName?.trim() || "Semua kader"}`;
  }

  if (filters.type === "tpk") {
    const parts = [terms.isNew ? "Recap Jumlah Pendampingan KRS" : "Recap Jumlah Pendampingan Kelompok Sasaran"];
    const monthLabel = tpkMonthLabel(filters);
    if (monthLabel) parts.push(monthLabel);
    const teamNumber = options.teamName?.trim() ?? "";
    if (filters.teamId && teamNumber) {
      parts.push(terms.isNew || /^tim\b/i.test(teamNumber) ? teamNumber : `Tim ${teamNumber}`);
    }
    return parts.join(" ");
  }

  return `${reportTypeLabel(filters.type, options.structure)} - ${options.period}`;
}

async function reportFilterNames(supabase: SupabaseClient, filters: ReportFilters) {
  let cadreName = "";
  let teamName = "";
  if (!filters.cadreId && !filters.teamId) return { cadreName, teamName };
  const periods = await loadPeriods(supabase);
  if (filters.cadreId) {
    const { data } = periods
      ? await supabase.from("period_cadres").select("name").eq("period_year", filters.year).eq("cadre_id", filters.cadreId).maybeSingle()
      : await supabase.from("cadres").select("name").eq("id", filters.cadreId).maybeSingle();
    cadreName = String(data?.name ?? "");
  }
  if (filters.teamId) {
    const { data } = periods
      ? await supabase.from("period_teams").select("team_number").eq("period_year", filters.year).eq("team_id", filters.teamId).maybeSingle()
      : await supabase.from("tpk_teams").select("team_number").eq("id", filters.teamId).maybeSingle();
    teamName = String(data?.team_number ?? "");
  }
  return { cadreName: cadreName.trim(), teamName: teamName.trim() };
}

export async function reportDownloadName(
  supabase: SupabaseClient,
  filters: ReportFilters,
  report: ReportDocument,
  extension: string,
) {
  const { cadreName, teamName } = await reportFilterNames(supabase, filters);

  return safeDownloadName(
    defaultReportTitle(filters, {
      cadreName,
      teamName,
      period: report.period,
      ppkbdMonthLabel: report.ppkbdFormat?.monthLabel,
      structure: report.structure,
    }),
    extension,
  );
}
