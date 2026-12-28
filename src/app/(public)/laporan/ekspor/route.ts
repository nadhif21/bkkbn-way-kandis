import { NextResponse, type NextRequest } from "next/server";
import { createExcelReport } from "@/lib/reports/excel";
import { createPdfReport } from "@/lib/reports/pdf";
import { contentDisposition, reportDownloadName } from "@/lib/reports/filename";
import { loadPublicReport } from "@/lib/public/reports";
import { createClient } from "@/lib/supabase/server";
import { createPublicReportClient } from "@/lib/public/report-client";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const format = params.get("format") === "xlsx" ? "xlsx" : params.get("format") === "pdf" ? "pdf" : null;
  if (!format) {
    return NextResponse.json({ message: "Format ekspor harus pdf atau xlsx." }, { status: 400 });
  }

  const result = await loadPublicReport(params);
  if (!result.ok) {
    return NextResponse.json({ message: result.message }, { status: result.status, headers: { "Cache-Control": "no-store" } });
  }

  const { report, filters } = result;
  const supabase = await createClient();
  const source = await createPublicReportClient(supabase);
  const name = await reportDownloadName(
    "error" in source ? supabase : source.client,
    filters,
    report,
    format,
  );
  const body = format === "xlsx" ? new Uint8Array(await createExcelReport(report)) : await createPdfReport(report);
  const inline = format === "pdf" && params.get("tampil") === "inline";

  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type":
        format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/pdf",
      "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
