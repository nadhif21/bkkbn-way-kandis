"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { describeDatabaseError } from "@/lib/supabase/errors";
import type { FormState } from "@/app/admin/(protected)/actions";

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
