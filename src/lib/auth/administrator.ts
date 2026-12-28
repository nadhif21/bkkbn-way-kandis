import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/utils";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE } from "@/lib/supabase/server";

export type AdministratorProfile = {
  userId: string | null;
  fullName: string;
  email: string;
};

export type AdministratorState =
  | { status: "administrator"; profile: AdministratorProfile }
  | { status: "anonymous" }
  | { status: "not-administrator" }
  | { status: "unavailable"; message: string };

export async function getAdministratorState(): Promise<AdministratorState> {
  if (!hasSupabaseEnv()) {
    return {
      status: "unavailable",
      message: "Konfigurasi Supabase belum tersedia.",
    };
  }

  const supabase = await createClient();
  const cookieStore = await cookies();
  const pinSession = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;

  if (pinSession && /^[0-9a-f]{64}$/.test(pinSession)) {
    const { data, error } = await supabase.rpc("admin_pin_session_info");
    if (error) {
      if (error.code === "PGRST202") {
        return {
          status: "unavailable",
          message: "Login PIN belum tersedia di database. Migration login PIN belum diterapkan.",
        };
      }
    } else if (data?.ok) {
      return {
        status: "administrator",
        profile: {
          userId: data.user_id ?? null,
          fullName: data.full_name ?? "Administrator BKKBN Way Kandis",
          email: data.email ?? "",
        },
      };
    }
  }

  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) {
    return { status: "anonymous" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("user_id, full_name, email")
    .eq("user_id", userId)
    .maybeSingle();

  if (profileError) {
    return {
      status: "unavailable",
      message:
        "Profil administrator tidak dapat diperiksa. Pastikan migration database sudah dijalankan.",
    };
  }

  if (!profile) {
    return { status: "not-administrator" };
  }

  return {
    status: "administrator",
    profile: {
      userId: profile.user_id,
      fullName: profile.full_name,
      email: profile.email,
    },
  };
}

export async function requireAdministrator(): Promise<AdministratorProfile> {
  const state = await getAdministratorState();

  if (state.status === "administrator") {
    return state.profile;
  }

  if (state.status === "anonymous") {
    redirect("/admin");
  }

  redirect("/admin/akses-ditolak");
}

export async function requireAdministratorForAction() {
  const state = await getAdministratorState();

  if (state.status !== "administrator") {
    return {
      ok: false as const,
      message: "Sesi administrator tidak valid. Silakan masuk kembali.",
    };
  }

  const supabase = await createClient();
  return { ok: true as const, supabase, profile: state.profile };
}
