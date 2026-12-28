import { NextResponse, type NextRequest } from "next/server";
import { getAdministratorState } from "@/lib/auth/administrator";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const state = await getAdministratorState();
  if (state.status !== "administrator") {
    return NextResponse.json({ message: "Akses ditolak." }, { status: state.status === "anonymous" ? 401 : 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ message: "Arsip tidak ditemukan." }, { status: 404 });
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("report_archives")
    .select("storage_path, title, report_type")
    .eq("id", id)
    .maybeSingle();

  if (!data || data.report_type === "baduta-balita" || data.report_type === "ibu-hamil") {
    return NextResponse.json({ message: "Arsip tidak ditemukan." }, { status: 404 });
  }

  const safeName = `${String(data.title).replace(/[^a-zA-Z0-9-_ ]/g, "").trim() || "laporan"}.pdf`;
  const { data: signed, error } = await supabase.storage
    .from("reports")
    .createSignedUrl(data.storage_path, 60, { download: safeName });

  if (error || !signed) {
    return NextResponse.json({ message: "Berkas arsip tidak dapat diakses." }, { status: 404 });
  }

  return NextResponse.redirect(signed.signedUrl, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
