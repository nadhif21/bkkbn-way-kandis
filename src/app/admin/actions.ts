"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, ADMIN_SESSION_COOKIE } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/utils";
export type LoginState = {
  message?: string;
};

const SESSION_SECONDS = 12 * 60 * 60;

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const pin = String(formData.get("pin") ?? "").trim();

  if (!/^\d{4}$/.test(pin)) {
    return { message: "PIN harus terdiri dari 4 angka." };
  }

  if (!hasSupabaseEnv()) {
    return { message: "Konfigurasi Supabase belum tersedia." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_pin_login", { p_pin: pin });

  if (error) {
    return {
      message:
        error.code === "PGRST202"
          ? "Login PIN belum tersedia di database. Migration login PIN belum diterapkan."
          : "Login tidak dapat diproses. Silakan coba lagi.",
    };
  }

  if (!data?.ok || typeof data.token !== "string") {
    return { message: data?.message ?? "PIN salah." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, data.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });

  redirect("/admin/dashboard");
}

export async function logout() {
  const cookieStore = await cookies();
  if (hasSupabaseEnv()) {
    const supabase = await createClient();
    if (cookieStore.get(ADMIN_SESSION_COOKIE)?.value) {
      await supabase.rpc("admin_pin_logout");
    }
    await supabase.auth.signOut();
  }
  cookieStore.delete(ADMIN_SESSION_COOKIE);
  redirect("/admin");
}
