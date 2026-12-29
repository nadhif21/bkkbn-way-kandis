import { buildReport, parseReportFilters } from "@/lib/reports/data";
import { reportUsesFilter, type ReportDocument, type ReportFilters } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/server";
import { createPublicReportClient } from "./report-client";

export async function loadPublicReport(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): Promise<
  | { ok: true; report: ReportDocument; filters: ReportFilters }
  | { ok: false; message: string; status: number }
> {
  const supabase = await createClient();
  const source = await createPublicReportClient(supabase);
  if ("error" in source) return { ok: false, message: source.error, status: 503 };

  let input = params;
  if (source.periodYear) {
    const year = String(source.periodYear);
    if (params instanceof URLSearchParams) {
      const next = new URLSearchParams(params);
      next.set("tahun", year);
      input = next;
    } else {
      input = { ...params, tahun: year };
    }
  }
  const filters = parseReportFilters(input);
  if ("error" in filters) return { ok: false, message: filters.error, status: 400 };

  try {
    const report = await buildReport(source.client, filters);
    if (!reportUsesFilter(filters.type, "cadre", report.structure)) filters.cadreId = null;
    return { ok: true, report, filters };
  } catch {
    return { ok: false, message: "Laporan tidak dapat dibuat. Silakan coba lagi.", status: 500 };
  }
}
