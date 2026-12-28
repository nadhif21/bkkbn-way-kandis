"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministratorForAction } from "@/lib/auth/administrator";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { describeDatabaseError } from "@/lib/supabase/errors";
import type { FormState } from "@/app/admin/(protected)/actions";

const signerTypes = new Set(["kader_sub_ppkbd", "plkb"]);
const MAX_SIZE = 2 * 1024 * 1024;

function detectImage(bytes: Uint8Array): { mime: string; extension: string } | null {
  if (
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { mime: "image/png", extension: "png" };
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  return null;
}

export async function uploadSignature(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const signerType = String(formData.get("signer_type") ?? "");
  const signerName = String(formData.get("signer_name") ?? "").trim();
  const signerPosition = String(formData.get("signer_position") ?? "").trim();
  const file = formData.get("file");
  const values = { signer_type: signerType, signer_name: signerName, signer_position: signerPosition };
  const errors: Record<string, string> = {};

  if (!signerTypes.has(signerType)) errors.signer_type = "Pilih jenis penanda tangan.";
  if (!signerName) errors.signer_name = "Nama penanda tangan wajib diisi.";
  if (signerName.length > 150) errors.signer_name = "Nama maksimal 150 karakter.";
  if (!signerPosition) errors.signer_position = "Jabatan wajib diisi.";
  if (signerPosition.length > 150) errors.signer_position = "Jabatan maksimal 150 karakter.";
  if (!(file instanceof File) || file.size === 0) errors.file = "Pilih berkas gambar tanda tangan.";
  else if (file.size > MAX_SIZE) errors.file = "Ukuran berkas maksimal 2 MB.";

  if (signerType === "kader_sub_ppkbd" && signerName) {
    const { data: cadre, error: cadreError } = await auth.supabase
      .from("cadres")
      .select("id")
      .eq("name", signerName)
      .is("deleted_at", null)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    if (cadreError) return { status: "error", message: describeDatabaseError(cadreError), values };
    if (!cadre) errors.signer_name = "Pilih nama kader dari daftar kader Sub PPKBD.";
  }

  if (Object.keys(errors).length > 0 || !(file instanceof File)) {
    return { status: "error", message: "Periksa kembali isian yang ditandai.", errors, values };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = detectImage(bytes);
  if (!image) {
    return {
      status: "error",
      message: "Berkas harus berupa gambar PNG atau JPEG.",
      errors: { file: "Format berkas tidak didukung." },
      values,
    };
  }

  const path =
    signerType === "plkb"
      ? `plkb-${Date.now()}.${image.extension}`
      : `kader-sub-ppkbd-${Date.now()}.${image.extension}`;

  const { error: uploadError } = await auth.supabase.storage
    .from("signatures")
    .upload(path, bytes, { contentType: image.mime, upsert: false });

  if (uploadError) {
    return {
      status: "error",
      message: /bucket/i.test(uploadError.message)
        ? "Bucket penyimpanan tanda tangan belum tersedia. Pastikan migration Storage sudah dijalankan."
        : "Gambar tanda tangan tidak dapat diunggah.",
      values,
    };
  }

  const { data: previous } = await auth.supabase
    .from("signature_settings")
    .select("id")
    .eq("signer_type", signerType)
    .eq("is_active", true);

  const previousIds = (previous ?? []).map((row) => row.id as string);
  if (previousIds.length > 0) {
    const { error } = await auth.supabase
      .from("signature_settings")
      .update({ is_active: false })
      .in("id", previousIds);
    if (error) {
      await auth.supabase.storage.from("signatures").remove([path]);
      return { status: "error", message: describeDatabaseError(error), values };
    }
  }

  const { data: inserted, error: insertError } = await auth.supabase
    .from("signature_settings")
    .insert({
      signer_type: signerType,
      signer_name: signerName,
      signer_position: signerPosition,
      storage_path: path,
      is_active: true,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    await auth.supabase.storage.from("signatures").remove([path]);
    if (previousIds.length > 0) {
      await auth.supabase.from("signature_settings").update({ is_active: true }).in("id", previousIds);
    }
    return { status: "error", message: describeDatabaseError(insertError), values };
  }


  revalidatePath("/admin", "layout");
  redirect("/admin/pengaturan/tanda-tangan?pesan=diunggah");
}

export async function updateSignature(
  id: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!UUID_PATTERN.test(id)) return { status: "error", message: "Identitas data tidak valid." };
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const signerName = String(formData.get("signer_name") ?? "").trim();
  const signerPosition = String(formData.get("signer_position") ?? "").trim();
  const isActive = formData.get("is_active") === "true";
  if (!signerName || !signerPosition) {
    return { status: "error", message: "Nama dan jabatan penanda tangan wajib diisi." };
  }

  const { data: current, error: readError } = await auth.supabase
    .from("signature_settings")
    .select("id, signer_type")
    .eq("id", id)
    .maybeSingle();
  if (readError) return { status: "error", message: describeDatabaseError(readError) };
  if (!current) return { status: "error", message: "Data tanda tangan tidak ditemukan." };

  if (current.signer_type === "kader_sub_ppkbd" && signerName) {
    const { data: cadre, error: cadreError } = await auth.supabase
      .from("cadres")
      .select("id")
      .eq("name", signerName)
      .is("deleted_at", null)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    if (cadreError) return { status: "error", message: describeDatabaseError(cadreError) };
    if (!cadre) {
      return { status: "error", message: "Pilih nama kader dari daftar kader Sub PPKBD." };
    }
  }

  if (isActive) {
    const { error } = await auth.supabase
      .from("signature_settings")
      .update({ is_active: false })
      .eq("signer_type", current.signer_type)
      .eq("is_active", true)
      .neq("id", id);
    if (error) return { status: "error", message: describeDatabaseError(error) };
  }

  const { error } = await auth.supabase
    .from("signature_settings")
    .update({ signer_name: signerName.slice(0, 150), signer_position: signerPosition.slice(0, 150), is_active: isActive })
    .eq("id", id);
  if (error) return { status: "error", message: describeDatabaseError(error) };


  revalidatePath("/admin", "layout");
  redirect("/admin/pengaturan/tanda-tangan?pesan=diubah");
}

export async function deleteSignature(
  id: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  void formData;
  if (!UUID_PATTERN.test(id)) return { status: "error", message: "Identitas data tidak valid." };
  const auth = await requireAdministratorForAction();
  if (!auth.ok) return { status: "error", message: auth.message };

  const { data, error } = await auth.supabase
    .from("signature_settings")
    .delete()
    .eq("id", id)
    .select("id, storage_path")
    .maybeSingle();
  if (error) return { status: "error", message: describeDatabaseError(error) };
  if (!data) return { status: "error", message: "Data tanda tangan tidak ditemukan." };

  await auth.supabase.storage.from("signatures").remove([data.storage_path]);


  revalidatePath("/admin", "layout");
  redirect("/admin/pengaturan/tanda-tangan?pesan=dihapus");
}
