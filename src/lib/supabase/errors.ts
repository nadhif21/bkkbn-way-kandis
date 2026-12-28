type DatabaseError = {
  code?: string;
  message?: string;
};

const constraintMessages: Record<string, string> = {
  profiles_single_administrator: "Sistem hanya dapat memiliki satu administrator.",
  tpk_teams_active_team_number_key:
    "Nomor tim tersebut sudah digunakan oleh tim yang masih aktif.",
  signature_settings_active_signer_type_key:
    "Jenis penanda tangan tersebut sudah memiliki tanda tangan aktif.",
  report_settings_single_row: "Pengaturan identitas wilayah hanya boleh memiliki satu baris.",
  sub_kb_records_family_year_key:
    "Keluarga ini sudah memiliki catatan kesertaan KB untuk tahun tersebut.",
};

export function describeDatabaseError(error: DatabaseError | null | undefined): string {
  if (!error) {
    return "Terjadi kesalahan saat mengakses database.";
  }

  const message = error.message ?? "";
  for (const [constraint, text] of Object.entries(constraintMessages)) {
    if (message.includes(constraint)) {
      return text;
    }
  }

  switch (error.code) {
    case "P0001":
      return message || "Data tidak dapat disimpan.";
    case "23505":
      return "Data dengan nilai yang sama sudah tersimpan.";
    case "23503":
      if (/delete|update/i.test(message) && /violates/i.test(message)) {
        return "Data tidak dapat dihapus karena masih digunakan oleh data lain.";
      }
      return "Data terkait yang dipilih tidak ditemukan.";
    case "23514":
      return "Ada nilai yang tidak sesuai ketentuan validasi. Periksa kembali isian formulir.";
    case "23502":
      return "Ada kolom wajib yang belum diisi.";
    case "22P02":
    case "22007":
    case "22008":
      return "Format salah satu nilai tidak valid.";
    case "22003":
      return "Nilai angka berada di luar rentang yang diperbolehkan.";
    case "42501":
      return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
    case "PGRST205":
    case "42P01":
      return "Tabel database belum tersedia. Pastikan migration sudah dijalankan.";
    case "PGRST116":
      return "Data tidak ditemukan atau tidak dapat diakses.";
    default:
      return "Data tidak dapat disimpan. Periksa kembali isian dan coba lagi.";
  }
}
