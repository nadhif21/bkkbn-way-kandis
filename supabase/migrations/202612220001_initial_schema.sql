-- Migration awal skema database BKKBN Way Kandis.
-- File ini disusun untuk diperiksa dan dijalankan melalui Supabase SQL Editor.
-- Migration ini tidak membuat akun administrator dan tidak membuat bucket Storage.

BEGIN;

-- ============================================================================
-- 1. Fungsi pendukung
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM anon;

-- ============================================================================
-- 2. Administrator
-- ============================================================================

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_full_name_not_blank CHECK (btrim(full_name) <> ''),
  CONSTRAINT profiles_email_not_blank CHECK (btrim(email) <> '')
);

COMMENT ON TABLE public.profiles IS
  'Profil administrator. Akun dibuat secara manual dan tidak ada registrasi publik.';

-- Sistem hanya memiliki satu administrator.
CREATE UNIQUE INDEX profiles_single_administrator
  ON public.profiles ((true));

-- Pemeriksaan administrator untuk RLS.
-- Fungsi dibuat setelah tabel profiles karena badan fungsi SQL diperiksa saat dibuat.
-- SECURITY DEFINER digunakan agar pembacaan public.profiles tidak memicu
-- evaluasi ulang policy pada tabel yang sama.
-- search_path dikosongkan agar nama objek selalu ditulis lengkap.
CREATE OR REPLACE FUNCTION public.is_administrator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_administrator() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_administrator() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_administrator() TO authenticated;

-- ============================================================================
-- 3. Master data
-- ============================================================================

CREATE TABLE public.cadres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  address text,
  cadre_type text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT cadres_name_not_blank CHECK (btrim(name) <> '')
);

COMMENT ON TABLE public.cadres IS
  'Master data kader. Kader tidak memiliki akun login.';
COMMENT ON COLUMN public.cadres.phone IS
  'Nomor telepon disimpan sebagai teks.';
COMMENT ON COLUMN public.cadres.deleted_at IS
  'Waktu penghapusan lunak agar riwayat yang terhubung ke kader tetap tersimpan.';

CREATE TABLE public.tpk_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_number text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tpk_teams_team_number_not_blank CHECK (btrim(team_number) <> '')
);

COMMENT ON TABLE public.tpk_teams IS 'Master data tim TPK.';

-- Nomor tim harus unik untuk tim yang masih aktif.
CREATE UNIQUE INDEX tpk_teams_active_team_number_key
  ON public.tpk_teams (team_number)
  WHERE is_active;

-- ============================================================================
-- 4. Pendampingan TPK
-- ============================================================================

CREATE TABLE public.tpk_assistance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.tpk_teams (id) ON DELETE RESTRICT,
  cadre_id uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  reporting_date date NOT NULL,
  target text,
  target_count integer NOT NULL DEFAULT 0,
  at_risk_count integer NOT NULL DEFAULT 0,
  assisted_count integer NOT NULL DEFAULT 0,
  intervention text,
  frequency text,
  funding_source text,
  assistance_actor text,
  data_source text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tpk_assistance_records_target_count_nonnegative CHECK (target_count >= 0),
  CONSTRAINT tpk_assistance_records_at_risk_count_nonnegative CHECK (at_risk_count >= 0),
  CONSTRAINT tpk_assistance_records_assisted_count_nonnegative CHECK (assisted_count >= 0)
);

COMMENT ON TABLE public.tpk_assistance_records IS 'Catatan pendampingan TPK.';

-- ============================================================================
-- 5. Akseptor KB
-- ============================================================================

CREATE TABLE public.acceptors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cadre_id uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  acceptor_name text NOT NULL,
  nik text,
  phone text,
  age smallint,
  children_count smallint,
  husband_name text,
  contraceptive_method text,
  installation_location text,
  installation_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acceptors_acceptor_name_not_blank CHECK (btrim(acceptor_name) <> ''),
  CONSTRAINT acceptors_age_nonnegative CHECK (age IS NULL OR age >= 0),
  CONSTRAINT acceptors_children_count_nonnegative CHECK (children_count IS NULL OR children_count >= 0)
);

COMMENT ON TABLE public.acceptors IS 'Data akseptor KB.';
COMMENT ON COLUMN public.acceptors.nik IS
  'NIK disimpan sebagai teks dan tidak dibuat unik karena sumber lama memiliki NIK duplikat.';
COMMENT ON COLUMN public.acceptors.phone IS
  'Nomor telepon disimpan sebagai teks.';

-- ============================================================================
-- 6. Keluarga atau PUS dan kesertaan KB
-- ============================================================================

CREATE TABLE public.sub_family_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cadre_id uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  husband_name text NOT NULL,
  wife_name text NOT NULL,
  wife_birth_date date,
  family_card_number text,
  nik_husband text,
  nik_wife text,
  address text,
  environment text,
  rt_number text,
  is_pus boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sub_family_records_husband_name_not_blank CHECK (btrim(husband_name) <> ''),
  CONSTRAINT sub_family_records_wife_name_not_blank CHECK (btrim(wife_name) <> '')
);

COMMENT ON TABLE public.sub_family_records IS
  'Identitas keluarga atau PUS. Dipisahkan dari catatan kesertaan KB agar satu keluarga dapat memiliki catatan tahunan.';
COMMENT ON COLUMN public.sub_family_records.nik_husband IS 'NIK disimpan sebagai teks dan tidak dibuat unik.';
COMMENT ON COLUMN public.sub_family_records.nik_wife IS 'NIK disimpan sebagai teks dan tidak dibuat unik.';
COMMENT ON COLUMN public.sub_family_records.family_card_number IS 'Nomor kartu keluarga disimpan sebagai teks.';

CREATE TABLE public.sub_kb_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.sub_family_records (id) ON DELETE RESTRICT,
  report_year smallint NOT NULL,
  pus_age_group text,
  jan text,
  feb text,
  mar text,
  apr text,
  mei text,
  jun text,
  jul text,
  ags text,
  sep text,
  okt text,
  nov text,
  des text,
  reason_not_kb text,
  counseling text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sub_kb_records_family_year_key UNIQUE (family_id, report_year),
  CONSTRAINT sub_kb_records_report_year_range CHECK (report_year BETWEEN 1900 AND 2200),
  CONSTRAINT sub_kb_records_jan_code CHECK (jan IS NULL OR btrim(jan) = '' OR jan IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_feb_code CHECK (feb IS NULL OR btrim(feb) = '' OR feb IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_mar_code CHECK (mar IS NULL OR btrim(mar) = '' OR mar IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_apr_code CHECK (apr IS NULL OR btrim(apr) = '' OR apr IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_mei_code CHECK (mei IS NULL OR btrim(mei) = '' OR mei IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_jun_code CHECK (jun IS NULL OR btrim(jun) = '' OR jun IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_jul_code CHECK (jul IS NULL OR btrim(jul) = '' OR jul IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_ags_code CHECK (ags IS NULL OR btrim(ags) = '' OR ags IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_sep_code CHECK (sep IS NULL OR btrim(sep) = '' OR sep IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_okt_code CHECK (okt IS NULL OR btrim(okt) = '' OR okt IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_nov_code CHECK (nov IS NULL OR btrim(nov) = '' OR nov IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_des_code CHECK (des IS NULL OR btrim(des) = '' OR des IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K')),
  CONSTRAINT sub_kb_records_reason_not_kb_code CHECK (
    reason_not_kb IS NULL
    OR btrim(reason_not_kb) = ''
    OR reason_not_kb IN ('HAMIL', 'IAS', 'IAT', 'TIA')
  )
);

COMMENT ON TABLE public.sub_kb_records IS
  'Kesertaan KB per keluarga dan per tahun, dengan kolom bulanan Januari sampai Desember.';
COMMENT ON COLUMN public.sub_kb_records.pus_age_group IS
  'Kelompok usia PUS pada tahun laporan. Aturan pengelompokan umur masih perlu disepakati.';
COMMENT ON COLUMN public.sub_kb_records.jan IS
  'Kode KB: I = IUD, OW = MOW, OP = MOP, IP = Implan, S = Suntik, P = Pil, K = Kondom. Nilai kosong diperbolehkan.';
COMMENT ON COLUMN public.sub_kb_records.reason_not_kb IS
  'Alasan tidak KB: HAMIL, IAS, IAT, TIA. Nilai bulanan tidak diubah otomatis berdasarkan alasan ini.';
COMMENT ON COLUMN public.sub_kb_records.counseling IS 'Penyuluhan.';
COMMENT ON COLUMN public.sub_kb_records.notes IS 'Keterangan.';

-- ============================================================================
-- 7. Baduta/Balita dan riwayat pertumbuhan
-- ============================================================================

CREATE TABLE public.children (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_name text NOT NULL,
  nik text,
  gender text,
  birth_date date NOT NULL,
  birth_place text,
  father_name text,
  mother_name text,
  address text,
  environment text,
  rt_number text,
  cadre_id uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT children_child_name_not_blank CHECK (btrim(child_name) <> ''),
  CONSTRAINT children_gender_value CHECK (gender IS NULL OR gender IN ('L', 'P'))
);

COMMENT ON TABLE public.children IS 'Data identitas Baduta/Balita.';
COMMENT ON COLUMN public.children.nik IS 'NIK disimpan sebagai teks dan tidak dibuat unik.';

CREATE TABLE public.child_growth_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES public.children (id) ON DELETE RESTRICT,
  measurement_date date NOT NULL,
  weight_kg numeric(5, 2),
  height_cm numeric(5, 2),
  head_circumference_cm numeric(5, 2),
  notes text,
  recorded_by uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT child_growth_records_weight_positive CHECK (weight_kg IS NULL OR weight_kg > 0),
  CONSTRAINT child_growth_records_height_positive CHECK (height_cm IS NULL OR height_cm > 0),
  CONSTRAINT child_growth_records_head_circumference_positive CHECK (
    head_circumference_cm IS NULL OR head_circumference_cm > 0
  )
);

COMMENT ON TABLE public.child_growth_records IS
  'Riwayat pengukuran pertumbuhan anak. Satu anak dapat memiliki banyak catatan.';

-- ============================================================================
-- 8. Ibu hamil dan riwayat pemeriksaan
-- ============================================================================

CREATE TABLE public.pregnancy_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mother_name text NOT NULL,
  nik text,
  birth_date date,
  husband_name text,
  address text,
  environment text,
  rt_number text,
  pregnancy_number smallint,
  children_count smallint,
  pregnancy_start_date date,
  estimated_delivery_date date,
  cadre_id uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  status text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pregnancy_records_mother_name_not_blank CHECK (btrim(mother_name) <> ''),
  CONSTRAINT pregnancy_records_status_value CHECK (
    status IN ('hamil', 'melahirkan', 'selesai', 'lainnya')
  ),
  CONSTRAINT pregnancy_records_pregnancy_number_nonnegative CHECK (
    pregnancy_number IS NULL OR pregnancy_number >= 0
  ),
  CONSTRAINT pregnancy_records_children_count_nonnegative CHECK (
    children_count IS NULL OR children_count >= 0
  ),
  CONSTRAINT pregnancy_records_delivery_after_start CHECK (
    pregnancy_start_date IS NULL
    OR estimated_delivery_date IS NULL
    OR estimated_delivery_date >= pregnancy_start_date
  )
);

COMMENT ON TABLE public.pregnancy_records IS 'Data identitas dan informasi kehamilan.';
COMMENT ON COLUMN public.pregnancy_records.nik IS 'NIK disimpan sebagai teks dan tidak dibuat unik.';
COMMENT ON COLUMN public.pregnancy_records.status IS
  'Status kehamilan: hamil, melahirkan, selesai, lainnya.';

CREATE TABLE public.pregnancy_checkups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregnancy_id uuid NOT NULL REFERENCES public.pregnancy_records (id) ON DELETE RESTRICT,
  checkup_date date NOT NULL,
  gestational_age_weeks smallint,
  weight_kg numeric(5, 2),
  systolic_pressure smallint,
  diastolic_pressure smallint,
  assistance_description text,
  notes text,
  recorded_by uuid REFERENCES public.cadres (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pregnancy_checkups_gestational_age_nonnegative CHECK (
    gestational_age_weeks IS NULL OR gestational_age_weeks >= 0
  ),
  CONSTRAINT pregnancy_checkups_weight_positive CHECK (weight_kg IS NULL OR weight_kg > 0),
  CONSTRAINT pregnancy_checkups_systolic_positive CHECK (
    systolic_pressure IS NULL OR systolic_pressure > 0
  ),
  CONSTRAINT pregnancy_checkups_diastolic_positive CHECK (
    diastolic_pressure IS NULL OR diastolic_pressure > 0
  )
);

COMMENT ON TABLE public.pregnancy_checkups IS
  'Riwayat pemeriksaan dan pendampingan kehamilan. Satu kehamilan dapat memiliki banyak pemeriksaan.';

-- ============================================================================
-- 9. Pengaturan laporan dan tanda tangan
-- ============================================================================

CREATE TABLE public.signature_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signer_type text NOT NULL,
  signer_name text NOT NULL,
  signer_position text NOT NULL,
  storage_path text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signature_settings_signer_type_value CHECK (
    signer_type IN ('kader_sub_ppkbd', 'plkb')
  ),
  CONSTRAINT signature_settings_signer_name_not_blank CHECK (btrim(signer_name) <> ''),
  CONSTRAINT signature_settings_signer_position_not_blank CHECK (btrim(signer_position) <> ''),
  CONSTRAINT signature_settings_storage_path_not_blank CHECK (btrim(storage_path) <> '')
);

COMMENT ON TABLE public.signature_settings IS
  'Pengaturan gambar tanda tangan kader Sub PPKBD dan PLKB. File disimpan di bucket privat signatures.';

-- Hanya satu tanda tangan aktif untuk setiap jenis penanda tangan.
CREATE UNIQUE INDEX signature_settings_active_signer_type_key
  ON public.signature_settings (signer_type)
  WHERE is_active;

CREATE TABLE public.report_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  province text NOT NULL,
  city text NOT NULL,
  district text NOT NULL,
  village text NOT NULL,
  environment text,
  rt_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT report_settings_province_not_blank CHECK (btrim(province) <> ''),
  CONSTRAINT report_settings_city_not_blank CHECK (btrim(city) <> ''),
  CONSTRAINT report_settings_district_not_blank CHECK (btrim(district) <> ''),
  CONSTRAINT report_settings_village_not_blank CHECK (btrim(village) <> '')
);

COMMENT ON TABLE public.report_settings IS
  'Identitas wilayah untuk dokumen laporan.';

-- Identitas wilayah laporan hanya memiliki satu baris pengaturan.
CREATE UNIQUE INDEX report_settings_single_row
  ON public.report_settings ((true));

INSERT INTO public.report_settings (province, city, district, village)
VALUES ('Lampung', 'Bandar Lampung', 'Tanjung Senang', 'Way Kandis');

-- ============================================================================
-- 10. Arsip laporan dan log aktivitas
-- ============================================================================

CREATE TABLE public.report_archives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type text NOT NULL,
  report_year smallint NOT NULL,
  report_period text,
  title text NOT NULL,
  storage_path text NOT NULL,
  generated_by uuid REFERENCES public.profiles (user_id) ON DELETE RESTRICT,
  generated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT report_archives_report_type_not_blank CHECK (btrim(report_type) <> ''),
  CONSTRAINT report_archives_report_year_range CHECK (report_year BETWEEN 1900 AND 2200),
  CONSTRAINT report_archives_title_not_blank CHECK (btrim(title) <> ''),
  CONSTRAINT report_archives_storage_path_not_blank CHECK (btrim(storage_path) <> '')
);

COMMENT ON TABLE public.report_archives IS
  'Arsip laporan yang telah dihasilkan. PDF disimpan di bucket privat reports.';
COMMENT ON COLUMN public.report_archives.report_period IS
  'Periode laporan jika laporan memiliki periode selain tahun.';
COMMENT ON COLUMN public.report_archives.storage_path IS
  'Lokasi PDF di bucket privat reports.';

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles (user_id) ON DELETE RESTRICT,
  action text NOT NULL,
  table_name text,
  record_id uuid,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_logs_action_not_blank CHECK (btrim(action) <> '')
);

COMMENT ON TABLE public.activity_logs IS
  'Catatan aktivitas penting administrator. Jangan menyimpan NIK, nomor telepon, atau isi data sensitif secara lengkap.';

-- ============================================================================
-- 11. Index pencarian dan relasi
-- ============================================================================

CREATE INDEX cadres_name_idx ON public.cadres (name);

CREATE INDEX tpk_assistance_records_reporting_date_idx
  ON public.tpk_assistance_records (reporting_date);
CREATE INDEX tpk_assistance_records_team_id_reporting_date_idx
  ON public.tpk_assistance_records (team_id, reporting_date);
CREATE INDEX tpk_assistance_records_cadre_id_idx
  ON public.tpk_assistance_records (cadre_id);

CREATE INDEX acceptors_acceptor_name_idx ON public.acceptors (acceptor_name);
CREATE INDEX acceptors_nik_idx ON public.acceptors (nik);
CREATE INDEX acceptors_cadre_id_idx ON public.acceptors (cadre_id);

CREATE INDEX sub_family_records_wife_name_idx ON public.sub_family_records (wife_name);
CREATE INDEX sub_family_records_husband_name_idx ON public.sub_family_records (husband_name);
CREATE INDEX sub_family_records_cadre_id_idx ON public.sub_family_records (cadre_id);

CREATE INDEX sub_kb_records_report_year_idx ON public.sub_kb_records (report_year);

CREATE INDEX children_child_name_idx ON public.children (child_name);
CREATE INDEX children_birth_date_idx ON public.children (birth_date);
CREATE INDEX children_cadre_id_idx ON public.children (cadre_id);

CREATE INDEX child_growth_records_child_id_measurement_date_idx
  ON public.child_growth_records (child_id, measurement_date);
CREATE INDEX child_growth_records_recorded_by_idx
  ON public.child_growth_records (recorded_by);

CREATE INDEX pregnancy_records_mother_name_idx ON public.pregnancy_records (mother_name);
CREATE INDEX pregnancy_records_status_idx ON public.pregnancy_records (status);
CREATE INDEX pregnancy_records_cadre_id_idx ON public.pregnancy_records (cadre_id);

CREATE INDEX pregnancy_checkups_pregnancy_id_checkup_date_idx
  ON public.pregnancy_checkups (pregnancy_id, checkup_date);
CREATE INDEX pregnancy_checkups_recorded_by_idx
  ON public.pregnancy_checkups (recorded_by);

CREATE INDEX report_archives_report_type_report_year_idx
  ON public.report_archives (report_type, report_year);
CREATE INDEX report_archives_generated_by_idx
  ON public.report_archives (generated_by);

CREATE INDEX activity_logs_created_at_idx ON public.activity_logs (created_at);
CREATE INDEX activity_logs_user_id_idx ON public.activity_logs (user_id);

-- ============================================================================
-- 12. Trigger updated_at
-- ============================================================================

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER cadres_set_updated_at
  BEFORE UPDATE ON public.cadres
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER tpk_teams_set_updated_at
  BEFORE UPDATE ON public.tpk_teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER tpk_assistance_records_set_updated_at
  BEFORE UPDATE ON public.tpk_assistance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER acceptors_set_updated_at
  BEFORE UPDATE ON public.acceptors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER sub_family_records_set_updated_at
  BEFORE UPDATE ON public.sub_family_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER sub_kb_records_set_updated_at
  BEFORE UPDATE ON public.sub_kb_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER children_set_updated_at
  BEFORE UPDATE ON public.children
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER child_growth_records_set_updated_at
  BEFORE UPDATE ON public.child_growth_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER pregnancy_records_set_updated_at
  BEFORE UPDATE ON public.pregnancy_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER pregnancy_checkups_set_updated_at
  BEFORE UPDATE ON public.pregnancy_checkups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER signature_settings_set_updated_at
  BEFORE UPDATE ON public.signature_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER report_settings_set_updated_at
  BEFORE UPDATE ON public.report_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 13. Row Level Security
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cadres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tpk_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tpk_assistance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acceptors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_family_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_kb_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_growth_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pregnancy_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pregnancy_checkups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signature_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_archives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Seluruh hak tabel dicabut dari publik, pengguna anonim, dan pengguna yang login.
-- Pencabutan dari authenticated mencakup privilege bawaan Supabase, termasuk
-- TRUNCATE, REFERENCES, TRIGGER, dan privilege tabel lainnya.
-- Hak akses service_role tidak diubah.
REVOKE ALL ON TABLE
  public.profiles,
  public.cadres,
  public.tpk_teams,
  public.tpk_assistance_records,
  public.acceptors,
  public.sub_family_records,
  public.sub_kb_records,
  public.children,
  public.child_growth_records,
  public.pregnancy_records,
  public.pregnancy_checkups,
  public.signature_settings,
  public.report_settings,
  public.report_archives,
  public.activity_logs
FROM PUBLIC, anon, authenticated;

-- Profil administrator hanya dapat dibaca dan diubah oleh role authenticated.
-- Penambahan dan penghapusan profil dilakukan secara manual oleh pemilik proyek.
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.cadres,
  public.tpk_teams,
  public.tpk_assistance_records,
  public.acceptors,
  public.sub_family_records,
  public.sub_kb_records,
  public.children,
  public.child_growth_records,
  public.pregnancy_records,
  public.pregnancy_checkups,
  public.signature_settings,
  public.report_settings,
  public.report_archives
TO authenticated;

-- Log aktivitas hanya dapat dibaca dan ditambahkan.
GRANT SELECT, INSERT ON TABLE public.activity_logs TO authenticated;

-- Profil administrator tidak dapat dibuat atau dihapus melalui role aplikasi.
-- Pembuatan dan penghapusan profil administrator dilakukan secara manual
-- oleh pemilik proyek.
CREATE POLICY profiles_admin_select
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_administrator()));

CREATE POLICY profiles_admin_update
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_administrator()) AND user_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT public.is_administrator()) AND user_id = (SELECT auth.uid()));

CREATE POLICY cadres_admin_select ON public.cadres
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY cadres_admin_insert ON public.cadres
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY cadres_admin_update ON public.cadres
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY cadres_admin_delete ON public.cadres
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY tpk_teams_admin_select ON public.tpk_teams
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY tpk_teams_admin_insert ON public.tpk_teams
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY tpk_teams_admin_update ON public.tpk_teams
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY tpk_teams_admin_delete ON public.tpk_teams
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY tpk_assistance_records_admin_select ON public.tpk_assistance_records
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY tpk_assistance_records_admin_insert ON public.tpk_assistance_records
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY tpk_assistance_records_admin_update ON public.tpk_assistance_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY tpk_assistance_records_admin_delete ON public.tpk_assistance_records
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY acceptors_admin_select ON public.acceptors
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY acceptors_admin_insert ON public.acceptors
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY acceptors_admin_update ON public.acceptors
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY acceptors_admin_delete ON public.acceptors
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY sub_family_records_admin_select ON public.sub_family_records
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY sub_family_records_admin_insert ON public.sub_family_records
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY sub_family_records_admin_update ON public.sub_family_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY sub_family_records_admin_delete ON public.sub_family_records
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY sub_kb_records_admin_select ON public.sub_kb_records
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY sub_kb_records_admin_insert ON public.sub_kb_records
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY sub_kb_records_admin_update ON public.sub_kb_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY sub_kb_records_admin_delete ON public.sub_kb_records
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY children_admin_select ON public.children
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY children_admin_insert ON public.children
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY children_admin_update ON public.children
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY children_admin_delete ON public.children
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY child_growth_records_admin_select ON public.child_growth_records
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY child_growth_records_admin_insert ON public.child_growth_records
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY child_growth_records_admin_update ON public.child_growth_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY child_growth_records_admin_delete ON public.child_growth_records
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY pregnancy_records_admin_select ON public.pregnancy_records
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_records_admin_insert ON public.pregnancy_records
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_records_admin_update ON public.pregnancy_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_records_admin_delete ON public.pregnancy_records
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY pregnancy_checkups_admin_select ON public.pregnancy_checkups
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_checkups_admin_insert ON public.pregnancy_checkups
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_checkups_admin_update ON public.pregnancy_checkups
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY pregnancy_checkups_admin_delete ON public.pregnancy_checkups
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY signature_settings_admin_select ON public.signature_settings
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY signature_settings_admin_insert ON public.signature_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY signature_settings_admin_update ON public.signature_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY signature_settings_admin_delete ON public.signature_settings
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY report_settings_admin_select ON public.report_settings
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY report_settings_admin_insert ON public.report_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY report_settings_admin_update ON public.report_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY report_settings_admin_delete ON public.report_settings
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY report_archives_admin_select ON public.report_archives
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY report_archives_admin_insert ON public.report_archives
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY report_archives_admin_update ON public.report_archives
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_administrator()))
  WITH CHECK ((SELECT public.is_administrator()));
CREATE POLICY report_archives_admin_delete ON public.report_archives
  FOR DELETE TO authenticated USING ((SELECT public.is_administrator()));

CREATE POLICY activity_logs_admin_select ON public.activity_logs
  FOR SELECT TO authenticated USING ((SELECT public.is_administrator()));
CREATE POLICY activity_logs_admin_insert ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_administrator())
    AND user_id = (SELECT auth.uid())
  );

COMMIT;
