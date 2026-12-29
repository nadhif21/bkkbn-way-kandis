# Penyiapan Supabase dan Administrator

Langkah berikut hanya dapat dilakukan pemilik proyek melalui dashboard Supabase. Jangan mengirim kata sandi, secret key, atau service role key melalui chat maupun menyimpannya di Git.

## 1. Migration

Jalankan isi berkas berikut secara berurutan di Supabase SQL Editor:

1. `supabase/migrations/202612220001_initial_schema.sql`
2. `supabase/migrations/202612220002_private_storage.sql`
3. `supabase/migrations/202612220003_legacy_snapshot_storage.sql`
4. `supabase/migrations/202612220004_public_access.sql` — akses publik terbatas untuk melihat, menambah, dan mengubah data pendataan, serta laporan publik.
5. `supabase/migrations/202612220005_admin_pin_login.sql` — login administrator menggunakan PIN 4 digit. Berkas ini disimpan terpisah oleh pemilik proyek karena berisi hash PIN awal.
6. `supabase/migrations/202612220006_cadre_rt_environment.sql`
7. `supabase/migrations/202612220007_remove_child_pregnancy_access.sql`
8. `supabase/migrations/202612220008_remove_activity_logs.sql`
9. `supabase/migrations/202612280009_period_management.sql`
10. `supabase/migrations/202612280010_remove_period_lock_and_delete_period.sql`
11. `supabase/migrations/202612280011_remove_report_archives.sql`
12. `supabase/migrations/202612280012_period_structure.sql`

Setelah itu jalankan `docs/supabase-verification.sql` untuk memeriksa tabel, constraint, privilege, policy, bucket, dan jumlah data.

## 2. Menonaktifkan pendaftaran publik

1. Buka **Authentication → Sign In / Providers**.
2. Nonaktifkan **Allow new users to sign up**.
3. Simpan perubahan.

Aplikasi tidak memiliki halaman pendaftaran. Akun yang login tetapi tidak tercatat di `public.profiles` tetap ditolak oleh aplikasi dan RLS.

## 3. Login administrator dengan PIN

Login administrator di `/admin` menggunakan PIN 4 digit. Email dan kata sandi tidak diperlukan.

Setelah migration `202612220005_admin_pin_login.sql` dijalankan, buka `/admin`, masukkan PIN awal yang dipegang pemilik proyek, lalu segera ganti PIN melalui **Pengaturan → PIN administrator**.

Ketentuan login PIN:

- PIN disimpan di database sebagai hash.
- Sesi PIN berlaku 12 jam dan disimpan dalam cookie HttpOnly.
- Setelah 5 kali PIN salah, login PIN dikunci selama 15 menit.
- Pengubahan PIN mengeluarkan sesi PIN pada perangkat lain.
- Profil pada `public.profiles` bersifat opsional. Jika profil tersedia, nama dan identitasnya digunakan pada tampilan administrator.

## 4. Masuk ke aplikasi

Buka `/admin`, lalu masuk dengan PIN administrator. Unggah gambar tanda tangan melalui **Pengaturan → Tanda Tangan**.

## 5. Migrasi data lama

1. Buka **Pengaturan → Migrasi Data Lama**.
2. Buat pratinjau, unduh berkas rekonsiliasi, dan periksa baris yang ditahan.
3. Centang konfirmasi dan jalankan impor.
4. Cocokkan jumlah data menggunakan bagian 8 pada `docs/supabase-verification.sql`.

Sumber data lama dan website lama tidak diubah oleh proses ini.
