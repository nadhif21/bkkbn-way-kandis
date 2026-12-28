import { NextResponse, type NextRequest } from "next/server";
import { getAdministratorState } from "@/lib/auth/administrator";
import { RECONCILIATION_PATTERN, SNAPSHOT_PATTERN } from "@/lib/migration/snapshot";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const state = await getAdministratorState();
  if (state.status !== "administrator") {
    return NextResponse.json({ message: "Akses ditolak." }, { status: state.status === "anonymous" ? 401 : 403 });
  }

  const path = request.nextUrl.searchParams.get("berkas") ?? "";
  if (!SNAPSHOT_PATTERN.test(path) && !RECONCILIATION_PATTERN.test(path)) {
    return NextResponse.json({ message: "Berkas tidak ditemukan." }, { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("legacy-sources").download(path);
  if (error || !data) {
    return NextResponse.json({ message: "Berkas tidak dapat diakses." }, { status: 404 });
  }

  const fileName = path.split("/").pop() ?? "berkas";
  return new NextResponse(await data.arrayBuffer(), {
    headers: {
      "Content-Type": path.endsWith(".json")
        ? "application/json"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
