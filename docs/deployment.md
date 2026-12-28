# Deployment dan Pemulihan

Deployment ke Vercel hanya dilakukan setelah seluruh production blocker pada `docs/implementation-progress.md` di repositori induk selesai dan pemilik proyek memberikan izin.

## Konfigurasi Vercel

1. Hubungkan repository ke proyek Vercel dengan **Root Directory** `bkkbn-way-kandis` jika repository memuat folder tersebut. Jika repository hanya berisi aplikasi, gunakan root repository.
2. Framework: Next.js. Perintah build: `npm run build`.
3. Environment variables untuk Production dan Preview:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Opsional untuk Migrasi Data Lama: `LEGACY_SOURCE_TPK`, `LEGACY_SOURCE_AKSEPTOR`, `LEGACY_SOURCE_KERJA`, `LEGACY_SOURCE_KB`, `LEGACY_SOURCE_PENDATAAN`
4. Jangan menambahkan secret key atau service role key. Aplikasi tidak memerlukannya.
5. Pada Supabase, buka **Authentication → URL Configuration** dan isi **Site URL** dengan URL production. Tambahkan URL tersebut dan URL preview yang digunakan ke **Redirect URLs**.
6. Pastikan pendaftaran pengguna baru nonaktif.

`.env.local` diabaikan Git melalui aturan `.env*`.

## Pemeriksaan setelah deployment

- Beranda menampilkan pilihan divisi dan tombol Mendata serta Melihat Data.
- Halaman data publik menampilkan data dan dapat menyimpan data baru.
- Laporan publik dapat dicetak dan diunduh sebagai PDF dan Excel.
- `/admin` meminta login administrator.
- Halaman administrasi mengarahkan pengunjung tanpa login ke `/admin`.
- Header keamanan tersedia pada respons.

## Rollback

1. Di Vercel, buka **Deployments**, pilih deployment sebelumnya yang berfungsi, lalu pilih **Promote to Production** atau **Instant Rollback**.
2. Migration database bersifat tambahan. Jika migration `202612220004_public_access.sql` perlu dinonaktifkan, cabut hak eksekusi fungsi publik melalui SQL Editor:

```sql
REVOKE EXECUTE ON FUNCTION public.public_list_records(text, text, uuid, integer, uuid, integer, integer, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.public_get_record(text, uuid, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.public_reference_options(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.public_save_record(text, uuid, jsonb, timestamptz, text, boolean, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.public_report_dataset(text) FROM anon, authenticated;
DROP POLICY IF EXISTS signatures_public_active_select ON storage.objects;
```

Pencabutan ini tidak menghapus data.

## Backup dan pemulihan data

- Gunakan fitur backup proyek Supabase sesuai paket yang digunakan. Periksa jadwal dan retensi backup di dashboard Supabase.
- Sebelum migrasi data lama, halaman **Pengaturan → Migrasi Data Lama** menyimpan salinan sumber ke bucket privat `legacy-sources` dan menyediakan berkas rekonsiliasi XLSX.
- Arsip laporan PDF tersimpan di bucket privat `reports`.
- Sumber lama di Google Sheets dan website lama tetap dipertahankan sampai migrasi diterima.
- Pemulihan database dilakukan melalui backup Supabase oleh pemilik proyek. Pemulihan dapat menimpa perubahan yang dibuat setelah waktu backup.
