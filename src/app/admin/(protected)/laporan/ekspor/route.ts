import { NextResponse, type NextRequest } from "next/server";
import { getAdministratorState } from "@/lib/auth/administrator";
import { buildReport, resolveReportFilters } from "@/lib/reports/data";
import { createExcelReport } from "@/lib/reports/excel";
import { createPdfReport } from "@/lib/reports/pdf";
import { contentDisposition, reportDownloadName } from "@/lib/reports/filename";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const state = await getAdministratorState();
  if (state.status !== "administrator") {
    return NextResponse.json({ message: "Akses ditolak." }, { status: state.status === "anonymous" ? 401 : 403 });
  }

  const params = request.nextUrl.searchParams;
  const supabase = await createClient();
  const { filters } = await resolveReportFilters(supabase, params);
  if ("error" in filters) {
    return NextResponse.json({ message: filters.error }, { status: 400 });
  }

  const format = params.get("format") === "xlsx" ? "xlsx" : params.get("format") === "pdf" ? "pdf" : null;
  if (!format) {
    return NextResponse.json({ message: "Format ekspor harus pdf atau xlsx." }, { status: 400 });
  }

  try {
    const report = await buildReport(supabase, filters);
    const name = await reportDownloadName(supabase, filters, report, format, params.get("nama"));
    const body =
      format === "xlsx"
        ? new Uint8Array(await createExcelReport(report))
        : await createPdfReport(report);

    return new NextResponse(Buffer.from(body), {
      headers: {
        "Content-Type":
          format === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
        "Content-Disposition": contentDisposition("attachment", name),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { message: "Laporan tidak dapat dibuat. Pastikan database dan penyimpanan sudah tersedia." },
      { status: 500 },
    );
  }
}
