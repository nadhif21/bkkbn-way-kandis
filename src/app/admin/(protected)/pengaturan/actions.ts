"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { describeDatabaseError } from "@/lib/supabase/errors";
import type { FormState } from "@/app/admin/(protected)/actions";

const fields = [
  ["province", "Provinsi", true],
  ["city", "Kabupaten/Kota", true],
  ["district", "Kecamatan", true],
  ["village", "Kelurahan", true],
  ["environment", "Lingkungan", false],
  ["rt_number", "RT", false],
] as const;

export async function saveReportSettings(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const values: Record<string, string | null> = {};
  const errors: Record<string, string> = {};
  const submitted: Record<string, string> = {};

  for (const [name, label, required] of fields) {
    const value = String(formData.get(name) ?? "").trim();
    submitted[name] = value;
    if (required && !value) errors[name] = `${label} wajib diisi.`;
    if (value.length > 150) errors[name] = `${label} maksimal 150 karakter.`;
    values[name] = value || null;
  }

  if (Object.keys(errors).length > 0) {
    return { status: "error", message: "Periksa kembali isian yang ditandai.", errors, values: submitted };
  }

  const { data: existing, error: readError } = await auth.supabase
    .from("report_settings")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (readError) return { status: "error", message: describeDatabaseError(readError), values: submitted };

  const result = existing
    ? await auth.supabase.from("report_settings").update(values).eq("id", existing.id).select("id").single()
    : await auth.supabase.from("report_settings").insert(values).select("id").single();

  if (result.error) {
    return { status: "error", message: describeDatabaseError(result.error), values: submitted };
  }


  revalidatePath("/admin", "layout");
  redirect("/admin/pengaturan?pesan=diubah");
}

export async function changeAdminPin(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const currentPin = String(formData.get("current_pin") ?? "").trim();
  const newPin = String(formData.get("new_pin") ?? "").trim();
  const confirmPin = String(formData.get("confirm_pin") ?? "").trim();

  if (!/^\d{4}$/.test(currentPin)) {
    return { status: "error", message: "PIN saat ini harus terdiri dari 4 angka." };
  }
  if (!/^\d{4}$/.test(newPin)) {
    return { status: "error", message: "PIN baru harus terdiri dari 4 angka." };
  }
  if (newPin !== confirmPin) {
    return { status: "error", message: "Konfirmasi PIN baru tidak sama." };
  }
  if (newPin === currentPin) {
    return { status: "error", message: "PIN baru harus berbeda dari PIN saat ini." };
  }

  const { data, error } = await auth.supabase.rpc("admin_pin_change", {
    p_current_pin: currentPin,
    p_new_pin: newPin,
  });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "PGRST202"
          ? "Pengaturan PIN belum tersedia di database. Migration login PIN belum diterapkan."
          : "PIN tidak dapat diubah. Silakan coba lagi.",
    };
  }
  if (!data?.ok) {
    return { status: "error", message: data?.message ?? "PIN tidak dapat diubah." };
  }

  revalidatePath("/admin", "layout");
  return { status: "success", message: "PIN administrator berhasil diubah." };
}

export async function saveProfile(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const fullName = String(formData.get("full_name") ?? "").trim();
  if (!fullName) {
    return { status: "error", message: "Nama wajib diisi.", errors: { full_name: "Nama wajib diisi." } };
  }
  if (fullName.length > 150) {
    return { status: "error", message: "Nama maksimal 150 karakter." };
  }

  if (!auth.profile.userId) {
    return {
      status: "error",
      message: "Profil administrator belum tersedia. Nama administrator belum dapat diubah.",
    };
  }

  const { error } = await auth.supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("user_id", auth.profile.userId);
  if (error) return { status: "error", message: describeDatabaseError(error) };


  revalidatePath("/admin", "layout");
  redirect("/admin/pengaturan?pesan=diubah");
}
