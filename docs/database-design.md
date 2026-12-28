# Rancangan Database BKKBN Way Kandis

Dokumen ini menjelaskan migration `supabase/migrations/202612220001_initial_schema.sql`.

Migration disusun untuk diperiksa sebelum dijalankan melalui Supabase SQL Editor. Migration belum dijalankan pada proyek Supabase.

## Tabel

| Tabel | Fungsi |
|---|---|
| `profiles` | Profil satu administrator yang terhubung dengan `auth.users`. |
| `cadres` | Master data kader. Kader tidak memiliki akun login. |
| `tpk_teams` | Master data tim TPK. |
| `tpk_assistance_records` | Catatan pendampingan TPK. |
| `acceptors` | Data akseptor KB. |
| `sub_family_records` | Identitas keluarga atau PUS. |
| `sub_kb_records` | Kesertaan KB per keluarga dan per tahun, dengan kolom Januari sampai Desember. |
| `children` | Identitas Baduta/Balita. |
| `child_growth_records` | Riwayat pengukuran pertumbuhan anak. |
| `pregnancy_records` | Identitas dan informasi kehamilan. |
| `pregnancy_checkups` | Riwayat pemeriksaan dan pendampingan kehamilan. |
| `signature_settings` | Pengaturan tanda tangan kader Sub PPKBD dan PLKB. |
| `report_settings` | Identitas wilayah untuk dokumen laporan. |
| `report_archives` | Arsip laporan yang telah dihasilkan. |
| `activity_logs` | Log aktivitas yang dihapus oleh migration `202612220008_remove_activity_logs.sql`. |

Seluruh tabel aplikasi berada pada schema `public`. Schema `auth` hanya digunakan sebagai tujuan foreign key `profiles.user_id` ke `auth.users.id`.

## Primary key

`profiles` menggunakan `user_id` bertipe UUID sebagai primary key sekaligus foreign key ke `auth.users.id`.

Tabel lainnya menggunakan `id` bertipe UUID sebagai primary key dengan nilai awal `gen_random_uuid()`.

## Relasi

| Kolom | Tujuan | Aturan penghapusan |
|---|---|---|
| `profiles.user_id` | `auth.users.id` | `RESTRICT` |
| `tpk_assistance_records.team_id` | `tpk_teams.id` | `RESTRICT` |
| `tpk_assistance_records.cadre_id` | `cadres.id` | `RESTRICT` |
| `acceptors.cadre_id` | `cadres.id` | `RESTRICT` |
| `sub_family_records.cadre_id` | `cadres.id` | `RESTRICT` |
| `sub_kb_records.family_id` | `sub_family_records.id` | `RESTRICT` |
| `children.cadre_id` | `cadres.id` | `RESTRICT` |
| `child_growth_records.child_id` | `children.id` | `RESTRICT` |
| `child_growth_records.recorded_by` | `cadres.id` | `RESTRICT` |
| `pregnancy_records.cadre_id` | `cadres.id` | `RESTRICT` |
| `pregnancy_checkups.pregnancy_id` | `pregnancy_records.id` | `RESTRICT` |
| `pregnancy_checkups.recorded_by` | `cadres.id` | `RESTRICT` |
| `report_archives.generated_by` | `profiles.user_id` | `RESTRICT` |
| `activity_logs.user_id` | `profiles.user_id` | `RESTRICT` |

`ON DELETE RESTRICT` mencegah penghapusan data induk yang masih dirujuk oleh riwayat. Kader memiliki kolom `deleted_at` untuk penghapusan lunak.

Relasi antara akseptor dan keluarga tidak dibuat karena identitas penghubung data lama belum terbukti konsisten.

## Kesertaan KB

`sub_kb_records` mempertahankan format laporan tahunan dengan kolom `jan`, `feb`, `mar`, `apr`, `mei`, `jun`, `jul`, `ags`, `sep`, `okt`, `nov`, dan `des`.

Kode metode kontrasepsi yang diterima pada kolom bulanan:

| Kode | Metode |
|---|---|
| `I` | IUD |
| `OW` | MOW |
| `OP` | MOP |
| `IP` | Implan |
| `S` | Suntik |
| `P` | Pil |
| `K` | Kondom |

Nilai `NULL` dan teks kosong diperbolehkan jika belum ada pendataan.

Kolom `reason_not_kb` menerima `HAMIL`, `IAS`, `IAT`, dan `TIA`, serta nilai kosong. Nilai bulanan tidak diubah otomatis berdasarkan alasan tidak KB.

Kolom tambahan pada catatan tahunan:

- `pus_age_group`: kelompok usia PUS.
- `counseling`: penyuluhan.
- `notes`: keterangan.

Satu keluarga hanya dapat memiliki satu catatan untuk satu tahun melalui unique constraint `(family_id, report_year)`.

## Constraint

- Kolom teks wajib tidak boleh hanya berisi spasi.
- NIK dan nomor telepon bertipe `text`. NIK tidak memiliki unique constraint.
- Jumlah pada pendampingan TPK tidak boleh negatif.
- Usia dan jumlah anak pada akseptor tidak boleh negatif.
- Jenis kelamin anak hanya `L` atau `P` jika diisi.
- Berat, tinggi, dan lingkar kepala harus lebih besar dari 0 jika diisi.
- Status kehamilan hanya `hamil`, `melahirkan`, `selesai`, atau `lainnya`.
- Nomor kehamilan dan jumlah anak pada data kehamilan tidak boleh negatif.
- Perkiraan tanggal persalinan tidak boleh mendahului tanggal mulai kehamilan jika keduanya diisi.
- Usia kehamilan dalam minggu tidak boleh negatif.
- Tekanan darah sistolik dan diastolik harus lebih besar dari 0 jika diisi.
- Jenis penanda tangan hanya `kader_sub_ppkbd` atau `plkb`.
- Tahun laporan berada pada rentang 1900 sampai 2200.
- Nomor tim unik untuk tim yang masih aktif.
- Hanya satu tanda tangan aktif untuk setiap jenis penanda tangan.
- `profiles` dibatasi menjadi paling banyak satu baris.
- `report_settings` dibatasi menjadi paling banyak satu baris.

Nilai awal `report_settings`:

- Provinsi: Lampung
- Kabupaten/Kota: Bandar Lampung
- Kecamatan: Tanjung Senang
- Kelurahan: Way Kandis

## Index

| Index | Kolom |
|---|---|
| `profiles_single_administrator` | ekspresi konstan, unik |
| `cadres_name_idx` | `name` |
| `tpk_teams_active_team_number_key` | `team_number` untuk tim aktif, unik |
| `tpk_assistance_records_reporting_date_idx` | `reporting_date` |
| `tpk_assistance_records_team_id_reporting_date_idx` | `team_id`, `reporting_date` |
| `tpk_assistance_records_cadre_id_idx` | `cadre_id` |
| `acceptors_acceptor_name_idx` | `acceptor_name` |
| `acceptors_nik_idx` | `nik` |
| `acceptors_cadre_id_idx` | `cadre_id` |
| `sub_family_records_wife_name_idx` | `wife_name` |
| `sub_family_records_husband_name_idx` | `husband_name` |
| `sub_family_records_cadre_id_idx` | `cadre_id` |
| `sub_kb_records_family_year_key` | `family_id`, `report_year`, unik |
| `sub_kb_records_report_year_idx` | `report_year` |
| `children_child_name_idx` | `child_name` |
| `children_birth_date_idx` | `birth_date` |
| `children_cadre_id_idx` | `cadre_id` |
| `child_growth_records_child_id_measurement_date_idx` | `child_id`, `measurement_date` |
| `child_growth_records_recorded_by_idx` | `recorded_by` |
| `pregnancy_records_mother_name_idx` | `mother_name` |
| `pregnancy_records_status_idx` | `status` |
| `pregnancy_records_cadre_id_idx` | `cadre_id` |
| `pregnancy_checkups_pregnancy_id_checkup_date_idx` | `pregnancy_id`, `checkup_date` |
| `pregnancy_checkups_recorded_by_idx` | `recorded_by` |
| `signature_settings_active_signer_type_key` | `signer_type` untuk tanda tangan aktif, unik |
| `report_settings_single_row` | ekspresi konstan, unik |
| `report_archives_report_type_report_year_idx` | `report_type`, `report_year` |
| `report_archives_generated_by_idx` | `generated_by` |
| `activity_logs_created_at_idx` | `created_at` |
| `activity_logs_user_id_idx` | `user_id` |

Primary key setiap tabel juga memiliki index unik.

## Waktu pencatatan

Fungsi `public.set_updated_at()` dipanggil oleh trigger `<nama_tabel>_set_updated_at` untuk memperbarui `updated_at` setiap kali baris diubah pada tabel yang memiliki kolom tersebut.

`report_archives` memakai `generated_at`. `activity_logs` memakai `created_at` dan bersifat hanya tambah.

## Keamanan dan RLS

RLS diaktifkan pada seluruh 15 tabel.

Fungsi `public.is_administrator()` mengembalikan `true` hanya jika `auth.uid()` sama dengan `profiles.user_id`. Fungsi ini memakai `SECURITY DEFINER` dan `search_path` kosong. Hak eksekusi dicabut dari `PUBLIC` dan `anon`, lalu diberikan kepada `authenticated`.

### Hak akses PostgreSQL

Supabase dapat memberikan seluruh privilege pada tabel baru di schema `public` kepada `anon`, `authenticated`, dan `service_role` secara bawaan. Privilege tersebut mencakup `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, dan, pada PostgreSQL 17, `MAINTAIN`.

Migration mencabut seluruh privilege pada ke-15 tabel aplikasi dari `PUBLIC`, `anon`, dan `authenticated`. Setelah pencabutan itu, migration memberikan kembali hanya privilege berikut kepada `authenticated`:

| Kategori | Tabel | Privilege untuk `authenticated` | Privilege yang tidak diberikan |
|---|---|---|---|
| Profil administrator | `profiles` | `SELECT`, `UPDATE` | `INSERT`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, dan privilege tabel lainnya |
| Tabel operasional | `cadres`, `tpk_teams`, `tpk_assistance_records`, `acceptors`, `sub_family_records`, `sub_kb_records`, `children`, `child_growth_records`, `pregnancy_records`, `pregnancy_checkups`, `signature_settings`, `report_settings`, `report_archives` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `TRUNCATE`, `REFERENCES`, `TRIGGER`, dan privilege tabel lainnya |
| Log aktivitas | `activity_logs` | `SELECT`, `INSERT` | `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, dan privilege tabel lainnya |

Role `anon` dan `PUBLIC` tidak memiliki privilege pada tabel aplikasi. Migration tidak mengubah hak akses `service_role`.

### Perbedaan privilege PostgreSQL dan RLS

Privilege PostgreSQL menentukan operasi yang boleh dijalankan suatu role pada tabel, misalnya membaca baris, menambah baris, atau menjalankan `TRUNCATE`. Jika privilege untuk suatu operasi tidak diberikan, operasi tersebut ditolak dengan kesalahan izin.

RLS menentukan baris yang dapat dilihat atau diubah setelah role memiliki privilege untuk operasi tersebut. Jika RLS aktif dan tidak ada policy yang mengizinkan operasi pada baris, pembacaan tidak menampilkan baris tersebut, sedangkan pembaruan atau penghapusan tidak mengubah baris. Penambahan baris yang tidak memenuhi policy ditolak.

`TRUNCATE` tidak dibatasi oleh RLS. Karena itu, `TRUNCATE` dicegah dengan mencabut privilege `TRUNCATE`, bukan dengan policy RLS. Privilege `REFERENCES` dan `TRIGGER` juga dicabut dari `authenticated` pada seluruh tabel aplikasi.

### Ketentuan policy

Seluruh policy hanya berlaku untuk role `authenticated` dan memeriksa `public.is_administrator()`.

- Pengguna anonim tidak memiliki hak akses ke tabel aplikasi dan tidak memiliki policy.
- Pengguna yang sudah login tetapi tidak tercatat di `profiles` tidak dapat membaca atau mengubah data.
- Administrator yang tercatat di `profiles` dapat membaca, menambah, mengubah, dan menghapus data operasional.
- Penambahan baris `profiles` tidak diizinkan melalui role `authenticated`, karena privilege `INSERT` tidak diberikan dan tidak ada policy `INSERT`.
- Administrator dapat membaca profil dan mengubah profil miliknya sendiri.
- Penghapusan baris `profiles` tidak diizinkan melalui role `authenticated`, karena privilege `DELETE` tidak diberikan dan tidak ada policy `DELETE`. Administrator tidak dapat menghapus profilnya sendiri melalui aplikasi.
- Pembuatan dan penghapusan profil administrator dilakukan secara manual oleh pemilik proyek.
- Mekanisme administrator tunggal tetap berlaku melalui unique index `profiles_single_administrator`.
- `activity_logs` hanya dapat dibaca dan ditambahkan oleh administrator. Penambahan log harus menggunakan `user_id` milik administrator yang sedang login.
- `activity_logs` tidak dapat diubah atau dihapus melalui role `authenticated`, karena privilege `UPDATE` dan `DELETE` tidak diberikan dan tidak ada policy untuk kedua operasi tersebut. `TRUNCATE` pada log juga tidak diizinkan karena privilege tersebut dicabut.
- Tidak ada akun administrator yang dibuat oleh migration.

Pemilik database yang menjalankan SQL Editor dapat melewati RLS dan batas privilege role aplikasi untuk pengelolaan manual.

## Login administrator dengan PIN

Migration `202612220005_admin_pin_login.sql` menambahkan login administrator menggunakan PIN 4 digit.

- Tabel `admin_pin` menyimpan salt dan hash PIN. Tabel `admin_pin_sessions` menyimpan hash token sesi beserta waktu kedaluwarsa.
- Kedua tabel memiliki RLS dan tidak diberi privilege untuk `anon` maupun `authenticated`.
- Fungsi `admin_pin_login` memeriksa PIN, membatasi percobaan yang salah, dan membuat sesi selama 12 jam.
- Fungsi `is_administrator()` mengembalikan benar jika pengguna tercatat di `profiles` atau jika header `x-bkkbn-admin-session` berisi token sesi PIN yang masih berlaku.
- Role `anon` mendapat privilege pada tabel operasional, tetapi policy RLS hanya mengizinkan akses jika sesi PIN valid.
- Policy storage untuk sesi PIN mengikuti hak administrator sebelumnya pada bucket `signatures`, `reports`, dan `legacy-sources`.
- Fungsi `admin_pin_change` hanya dapat mengubah PIN dari sesi administrator dan mengeluarkan sesi PIN lain.

## Akses publik

Migration `202612220004_public_access.sql` menyediakan akses publik terbatas sesuai keputusan pemilik proyek. Pengunjung tanpa login dapat melihat, menambah, dan mengubah data pada modul TPK, akseptor, data kerja, dan kesertaan KB. Pendataan Baduta/Balita dan Ibu Hamil telah dihapus dari aplikasi. Migration `202612220007_remove_child_pregnancy_access.sql` menutup akses publik ke modul tersebut tanpa menghapus data yang tersimpan.

- Sebelum migration 005, role `anon` tidak memiliki privilege langsung pada tabel. Migration 005 memberi privilege tabel kepada `anon` yang dibatasi policy sesi PIN administrator. Pengunjung tanpa sesi PIN tetap tidak dapat membaca atau mengubah baris secara langsung.
- Akses dilakukan melalui fungsi `SECURITY DEFINER`: `public_list_records`, `public_get_record`, `public_reference_options`, `public_save_record`, dan `public_report_dataset`.
- Fungsi hanya menerima modul dan kolom yang masuk daftar izin. Kolom di luar daftar ditolak.
- Tidak ada fungsi publik untuk menghapus data.
- Perubahan data memerlukan konfirmasi identitas catatan, pernyataan konfirmasi, dan versi `updated_at` yang masih sama.
- Keluarga dan tahun pada kesertaan KB, serta induk pada riwayat pertumbuhan dan pemeriksaan, tidak dapat dipindahkan melalui perubahan publik.
- Master kader dan tim TPK hanya tersedia sebagai pilihan nama atau nomor.
- Penambahan dan perubahan publik dicatat di `activity_logs` dengan `user_id` kosong dan tanpa isi data pribadi.
- Frekuensi permintaan dibatasi melalui tabel `public_request_limits`, yang tidak dapat dibaca langsung oleh `anon` atau `authenticated`.
- Profil administrator, log aktivitas, pengaturan tanda tangan, arsip, dan tabel pembatasan tidak dapat dibaca publik.
- Fungsi internal tidak dapat dijalankan oleh `anon` atau `authenticated`.

## Rancangan Storage

Bucket dibuat oleh migration `202612220002_private_storage.sql` dan `202612220003_legacy_snapshot_storage.sql`.

| Bucket | Visibility | Isi | Contoh lokasi |
|---|---|---|---|
| `signatures` | Privat | Gambar tanda tangan PNG/JPEG, maksimal 2 MB | `kader-sub-ppkbd-<waktu>.png`, `plkb-<waktu>.png` |
| `reports` | Privat | Arsip PDF laporan, maksimal 20 MB | `kesertaan-kb/2026/`, `tpk/2026/`, `akseptor/2026/`, `baduta-balita/2026/`, `ibu-hamil/2026/` |
| `legacy-sources` | Privat | Salinan sumber data lama dan berkas rekonsiliasi migrasi, maksimal 20 MB | `snapshots/`, `reconciliation/` |

Kebijakan akses:

- Pengunjung publik dan pengguna anonim hanya dapat membaca objek pada bucket `signatures` yang merupakan gambar tanda tangan aktif, agar gambar tersebut dapat dicantumkan pada PDF laporan publik. Policy ini dibuat oleh `202612220004_public_access.sql`.
- Pengunjung publik tidak dapat membaca objek pada bucket `reports` dan `legacy-sources`, serta tidak dapat mengunggah, mengubah, atau menghapus objek pada seluruh bucket.
- Pengguna yang sudah login tetapi tidak terdaftar di `profiles` tidak mendapat akses.
- Administrator yang terdaftar di `profiles` dapat membaca, mengunggah, mengubah, dan menghapus objek pada bucket `signatures`.
- Administrator hanya dapat membaca dan menambahkan objek pada bucket `reports` dan `legacy-sources`. Kedua bucket tidak memiliki policy pembaruan atau penghapusan agar arsip dan salinan sumber tetap utuh.
- Pemeriksaan akses menggunakan fungsi `public.is_administrator()`.
- File privat dibuka melalui signed URL atau melalui server yang memverifikasi sesi administrator.
- Service role key tidak digunakan di browser.

## Manajemen periode

Migration `202612280009_period_management.sql` menambahkan pengelolaan data per tahun periode.

- `periods` menyimpan tahun periode dan satu periode aktif.
- `areas` menyimpan pasangan RT/LK.
- `period_cadres`, `period_teams`, dan `period_officials` menyimpan salinan data Kader, Tim TPK, PPKBD, dan PLKB untuk setiap periode. Identitasnya tetap berada di `cadres`, `tpk_teams`, dan `officials`.
- `period_families` menghubungkan keluarga dengan RT/LK pada setiap periode. Kader pendamping keluarga adalah kader yang ditugaskan pada RT/LK tersebut di periode yang sama.
- `acceptors.period_year` menandai periode akseptor. Kesertaan KB memakai `report_year`, dan Pendampingan TPK memakai tahun dari `reporting_date`.
- Seluruh data yang sudah ada dimasukkan ke periode 2026.
- Fungsi publik hanya mengakses periode aktif.
- Migration `202612280010_remove_period_lock_and_delete_period.sql` menghapus penguncian periode dan menambahkan `admin_delete_period`. Fungsi ini menghapus periode yang tidak aktif beserta Kesertaan KB, Pendampingan TPK, Akseptor, dan penugasan personelnya. Data Kerja SUB PPKBD tetap disimpan.

## Hal yang masih memerlukan keputusan

1. Aturan kelompok umur PUS belum disepakati. Kolom `pus_age_group` disimpan sebagai teks tanpa daftar nilai tetap.
2. Struktur kolom Baduta/Balita dan Ibu Hamil dapat disesuaikan jika ada formulir operasional yang lebih spesifik.
3. Hubungan antara keluarga, akseptor, dan data kerja belum dibuat.
4. Metode kontrasepsi pada `acceptors.contraceptive_method` belum dibatasi ke daftar kode karena format sumber kolom tersebut belum ditentukan.
5. Tanggal pemeriksaan kehamilan yang mendahului tanggal pendataan kehamilan belum dibatasi oleh constraint, karena spesifikasi mengizinkan pengecualian dengan alasan yang diverifikasi.
6. Data lama yang tidak sesuai constraint perlu diperiksa sebelum diimpor. Constraint akan menolak nilai yang tidak sesuai, dan data tersebut tidak dihapus otomatis oleh migration.
7. Jenis laporan pada `report_archives.report_type` belum dibatasi ke daftar tetap karena format laporan selain Kesertaan KB masih dapat disesuaikan.
8. Kolom `report_archives.report_period` ditambahkan sebagai teks opsional untuk menyimpan periode laporan selain tahun.
