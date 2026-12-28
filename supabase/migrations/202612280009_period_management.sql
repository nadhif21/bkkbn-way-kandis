-- Manajemen periode tahunan.
-- Seluruh data yang sudah ada ditetapkan sebagai periode 2026.
-- Kader, Tim TPK, PPKBD, dan PLKB memiliki identitas induk dan salinan penugasan per periode.
-- Keluarga terhubung ke wilayah RT/LK per periode; kader pendamping mengikuti penugasan wilayah.

BEGIN;

-- ============================================================================
-- 1. Tabel periode
-- ============================================================================

CREATE TABLE public.periods (
  year smallint PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  source_year smallint REFERENCES public.periods (year) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT periods_year_range CHECK (year BETWEEN 1900 AND 2200),
  CONSTRAINT periods_active_unlocked CHECK (NOT (is_active AND is_locked))
);

CREATE UNIQUE INDEX periods_single_active ON public.periods ((true)) WHERE is_active;

CREATE TABLE public.areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rt_number text NOT NULL DEFAULT '',
  environment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT areas_not_empty CHECK (rt_number <> '' OR environment <> ''),
  CONSTRAINT areas_rt_length CHECK (char_length(rt_number) <= 20),
  CONSTRAINT areas_environment_length CHECK (char_length(environment) <= 150),
  CONSTRAINT areas_rt_environment_key UNIQUE (rt_number, environment)
);

CREATE TABLE public.period_cadres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_year smallint NOT NULL REFERENCES public.periods (year) ON DELETE RESTRICT,
  cadre_id uuid NOT NULL REFERENCES public.cadres (id) ON DELETE RESTRICT,
  name text NOT NULL,
  phone text,
  address text,
  cadre_type text,
  area_id uuid REFERENCES public.areas (id) ON DELETE RESTRICT,
  signature_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT period_cadres_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT period_cadres_year_cadre_key UNIQUE (period_year, cadre_id)
);

CREATE UNIQUE INDEX period_cadres_year_area_key
  ON public.period_cadres (period_year, area_id)
  WHERE area_id IS NOT NULL;

CREATE TABLE public.period_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_year smallint NOT NULL REFERENCES public.periods (year) ON DELETE RESTRICT,
  team_id uuid NOT NULL REFERENCES public.tpk_teams (id) ON DELETE RESTRICT,
  team_number text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT period_teams_number_not_blank CHECK (btrim(team_number) <> ''),
  CONSTRAINT period_teams_year_team_key UNIQUE (period_year, team_id),
  CONSTRAINT period_teams_year_number_key UNIQUE (period_year, team_number)
);

CREATE TABLE public.officials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT officials_name_not_blank CHECK (btrim(name) <> '')
);

CREATE TABLE public.period_officials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_year smallint NOT NULL REFERENCES public.periods (year) ON DELETE RESTRICT,
  role text NOT NULL,
  official_id uuid NOT NULL REFERENCES public.officials (id) ON DELETE RESTRICT,
  name text NOT NULL,
  position text NOT NULL,
  nip text,
  signature_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT period_officials_role_value CHECK (role IN ('ppkbd', 'plkb')),
  CONSTRAINT period_officials_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT period_officials_position_not_blank CHECK (btrim(position) <> ''),
  CONSTRAINT period_officials_year_role_key UNIQUE (period_year, role)
);

CREATE TABLE public.period_families (
  period_year smallint NOT NULL REFERENCES public.periods (year) ON DELETE RESTRICT,
  family_id uuid NOT NULL REFERENCES public.sub_family_records (id) ON DELETE CASCADE,
  area_id uuid REFERENCES public.areas (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_year, family_id)
);

CREATE INDEX period_families_family_idx ON public.period_families (family_id);
CREATE INDEX period_families_area_idx ON public.period_families (period_year, area_id);

-- ============================================================================
-- 2. Fungsi bantu
-- ============================================================================

CREATE OR REPLACE FUNCTION public.active_period_year()
RETURNS smallint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT year FROM public.periods WHERE is_active LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.period_normalize_name(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT lower(regexp_replace(btrim(coalesce(p_value, '')), '\s+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.period_normalize_rt(p_value text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := btrim(regexp_replace(btrim(coalesce(p_value, '')), '^rt[\s.:]*', '', 'i'));
BEGIN
  IF v ~ '^\d{1,2}$' THEN
    RETURN lpad(v, 2, '0');
  END IF;
  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_normalize_lk(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT upper(btrim(regexp_replace(btrim(coalesce(p_value, '')), '^(lk|lingkungan)[\s.:]*', '', 'i')));
$$;

CREATE OR REPLACE FUNCTION public.area_label(p_rt text, p_lk text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT concat_ws(' / ',
    CASE WHEN coalesce(p_rt, '') <> '' THEN 'RT ' || p_rt END,
    CASE WHEN coalesce(p_lk, '') <> '' THEN 'LK ' || p_lk END);
$$;

CREATE OR REPLACE FUNCTION public.period_ensure_area(p_rt text, p_lk text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rt text := public.period_normalize_rt(p_rt);
  v_lk text := public.period_normalize_lk(p_lk);
  v_id uuid;
BEGIN
  IF v_rt = '' AND v_lk = '' THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.areas (rt_number, environment) VALUES (v_rt, v_lk)
  ON CONFLICT (rt_number, environment) DO NOTHING;
  SELECT id INTO v_id FROM public.areas WHERE rt_number = v_rt AND environment = v_lk;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_age_group(p_birth date, p_year integer)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_age integer;
BEGIN
  IF p_birth IS NULL THEN
    RETURN NULL;
  END IF;
  v_age := p_year - extract(year FROM p_birth)::integer;
  IF extract(month FROM p_birth) > 1 OR extract(day FROM p_birth) > 1 THEN
    v_age := v_age - 1;
  END IF;
  IF v_age < 0 OR v_age >= 120 THEN
    RETURN NULL;
  END IF;
  IF v_age < 20 THEN RETURN '<20 TH'; END IF;
  IF v_age <= 30 THEN RETURN '20-30 TH'; END IF;
  RETURN '> 30 TH';
END;
$$;

CREATE OR REPLACE FUNCTION public.period_fill_kb(p_year integer, p_family_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.sub_kb_records (family_id, report_year, pus_age_group)
  SELECT pf.family_id, pf.period_year, public.period_age_group(f.wife_birth_date, pf.period_year)
  FROM public.period_families pf
  JOIN public.sub_family_records f ON f.id = pf.family_id
  WHERE pf.period_year = p_year
    AND (p_family_id IS NULL OR pf.family_id = p_family_id)
  ON CONFLICT (family_id, report_year) DO NOTHING;
$$;

-- ============================================================================
-- 3. Data awal periode 2026
-- ============================================================================

INSERT INTO public.periods (year, is_active) VALUES (2026, true);

ALTER TABLE public.acceptors ADD COLUMN period_year smallint;
UPDATE public.acceptors SET period_year = 2026;
ALTER TABLE public.acceptors
  ALTER COLUMN period_year SET DEFAULT public.active_period_year(),
  ALTER COLUMN period_year SET NOT NULL,
  ADD CONSTRAINT acceptors_period_year_fkey FOREIGN KEY (period_year) REFERENCES public.periods (year) ON DELETE RESTRICT;
CREATE INDEX acceptors_period_year_idx ON public.acceptors (period_year);

INSERT INTO public.period_cadres (period_year, cadre_id, name, phone, address, cadre_type, area_id, signature_path)
SELECT 2026, c.id, c.name, c.phone, c.address, c.cadre_type,
  public.period_ensure_area(c.rt_number, c.environment),
  coalesce(
    (SELECT s.storage_path FROM public.signature_settings s
      WHERE s.signer_type = 'kader_sub_ppkbd' AND s.is_active
        AND public.period_normalize_name(s.signer_name) = public.period_normalize_name(c.name)
      LIMIT 1),
    CASE WHEN public.period_normalize_name(c.name) = 'ana raufa' THEN 'public:tanda-tangan-ana-raufa.png' END
  )
FROM public.cadres c
WHERE c.deleted_at IS NULL
   OR EXISTS (SELECT 1 FROM public.sub_family_records f WHERE f.cadre_id = c.id)
   OR EXISTS (SELECT 1 FROM public.acceptors a WHERE a.cadre_id = c.id)
   OR EXISTS (SELECT 1 FROM public.tpk_assistance_records t WHERE t.cadre_id = c.id);

INSERT INTO public.period_teams (period_year, team_id, team_number, description)
SELECT 2026, t.id, t.team_number, t.description
FROM public.tpk_teams t
WHERE t.is_active OR EXISTS (SELECT 1 FROM public.tpk_assistance_records r WHERE r.team_id = t.id);

INSERT INTO public.period_families (period_year, family_id, area_id)
SELECT 2026, f.id,
  coalesce(pc.area_id, public.period_ensure_area(f.rt_number, f.environment))
FROM public.sub_family_records f
LEFT JOIN public.period_cadres pc ON pc.period_year = 2026 AND pc.cadre_id = f.cadre_id;

WITH official AS (
  INSERT INTO public.officials (name) VALUES ('Tri Murtini') RETURNING id, name
)
INSERT INTO public.period_officials (period_year, role, official_id, name, position)
SELECT 2026, 'ppkbd', id, name, 'PPKBD' FROM official;

WITH source AS (
  SELECT
    coalesce(s.signer_name, 'Jhon Carnegie, S. Kom.') AS name,
    coalesce(s.signer_position, 'PLKB') AS position,
    coalesce(s.storage_path, 'public:tanda-tangan-plkb.png') AS signature_path
  FROM (SELECT 1) seed
  LEFT JOIN public.signature_settings s ON s.signer_type = 'plkb' AND s.is_active
),
official AS (
  INSERT INTO public.officials (name) SELECT name FROM source RETURNING id
)
INSERT INTO public.period_officials (period_year, role, official_id, name, position, nip, signature_path)
SELECT 2026, 'plkb', official.id, source.name, source.position,
  CASE WHEN source.name ~* 'jhon\s+carnegie' THEN '198003232011011005' END,
  source.signature_path
FROM official, source;

-- ============================================================================
-- 4. Tampilan keluarga per periode
-- ============================================================================

CREATE VIEW public.period_family_view
WITH (security_invoker = true)
AS
SELECT
  f.id,
  pf.period_year,
  pf.area_id,
  a.rt_number AS area_rt,
  a.environment AS area_environment,
  CASE WHEN a.id IS NULL THEN NULL ELSE public.area_label(a.rt_number, a.environment) END AS area_label,
  pc.cadre_id,
  pc.name AS cadre_name,
  f.husband_name,
  f.wife_name,
  f.wife_birth_date,
  f.family_card_number,
  f.nik_husband,
  f.nik_wife,
  f.address,
  f.is_pus,
  f.notes,
  f.created_at,
  f.updated_at
FROM public.period_families pf
JOIN public.sub_family_records f ON f.id = pf.family_id
LEFT JOIN public.areas a ON a.id = pf.area_id
LEFT JOIN public.period_cadres pc ON pc.period_year = pf.period_year AND pc.area_id = pf.area_id;

-- ============================================================================
-- 5. Penguncian dan konsistensi periode
-- ============================================================================

CREATE OR REPLACE FUNCTION public.period_assert_open(p_year integer)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_locked boolean;
BEGIN
  SELECT is_locked INTO v_locked FROM public.periods WHERE year = p_year;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode % belum dibuat.', p_year USING ERRCODE = 'P0001';
  END IF;
  IF v_locked THEN
    RAISE EXCEPTION 'Periode % sedang dikunci. Buka kunci periode tersebut untuk melakukan koreksi.', p_year USING ERRCODE = 'P0001';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_guard_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_old_year integer;
  v_new_year integer;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN v_old := to_jsonb(OLD); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN v_new := to_jsonb(NEW); END IF;

  IF TG_TABLE_NAME = 'sub_kb_records' THEN
    v_old_year := (v_old ->> 'report_year')::integer;
    v_new_year := (v_new ->> 'report_year')::integer;
  ELSIF TG_TABLE_NAME = 'tpk_assistance_records' THEN
    v_old_year := extract(year FROM (v_old ->> 'reporting_date')::date)::integer;
    v_new_year := extract(year FROM (v_new ->> 'reporting_date')::date)::integer;
  ELSE
    v_old_year := (v_old ->> 'period_year')::integer;
    v_new_year := (v_new ->> 'period_year')::integer;
  END IF;

  IF v_old_year IS NOT NULL THEN PERFORM public.period_assert_open(v_old_year); END IF;
  IF v_new_year IS NOT NULL THEN PERFORM public.period_assert_open(v_new_year); END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF TG_TABLE_NAME IN ('tpk_assistance_records', 'acceptors') THEN
    IF v_new ->> 'cadre_id' IS NOT NULL
      AND (TG_OP = 'INSERT' OR v_new ->> 'cadre_id' IS DISTINCT FROM v_old ->> 'cadre_id' OR v_new_year <> v_old_year)
      AND NOT EXISTS (
        SELECT 1 FROM public.period_cadres
        WHERE period_year = v_new_year AND cadre_id = (v_new ->> 'cadre_id')::uuid
      ) THEN
      RAISE EXCEPTION 'Kader yang dipilih tidak bertugas pada periode %.', v_new_year USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'tpk_assistance_records'
    AND (TG_OP = 'INSERT' OR v_new ->> 'team_id' IS DISTINCT FROM v_old ->> 'team_id' OR v_new_year <> v_old_year)
    AND NOT EXISTS (
      SELECT 1 FROM public.period_teams
      WHERE period_year = v_new_year AND team_id = (v_new ->> 'team_id')::uuid
    ) THEN
    RAISE EXCEPTION 'Tim TPK yang dipilih tidak tersedia pada periode %.', v_new_year USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_attach_family()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := coalesce(nullif(current_setting('bkkbn.period_year', true), '')::integer, public.active_period_year());
  v_area uuid;
  v_period record;
BEGIN
  SELECT area_id INTO v_area FROM public.period_cadres WHERE period_year = v_year AND cadre_id = NEW.cadre_id;
  IF v_area IS NULL THEN
    v_area := public.period_ensure_area(NEW.rt_number, NEW.environment);
  END IF;

  INSERT INTO public.period_families (period_year, family_id, area_id)
  VALUES (v_year, NEW.id, v_area)
  ON CONFLICT DO NOTHING;

  -- Keluarga baru ikut tersedia pada periode berikutnya yang sudah disiapkan.
  FOR v_period IN SELECT year FROM public.periods WHERE year > v_year AND NOT is_locked LOOP
    INSERT INTO public.period_families (period_year, family_id, area_id)
    VALUES (v_period.year, NEW.id, v_area)
    ON CONFLICT DO NOTHING;
    PERFORM public.period_fill_kb(v_period.year, NEW.id);
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_attach_kb()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.period_families WHERE period_year = NEW.report_year AND family_id = NEW.family_id
  ) THEN
    INSERT INTO public.period_families (period_year, family_id, area_id)
    SELECT NEW.report_year, f.id, pc.area_id
    FROM public.sub_family_records f
    LEFT JOIN public.period_cadres pc ON pc.period_year = NEW.report_year AND pc.cadre_id = f.cadre_id
    WHERE f.id = NEW.family_id
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- Identitas induk baru yang dibuat di luar panel periode otomatis masuk periode aktif.
CREATE OR REPLACE FUNCTION public.period_attach_personnel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
BEGIN
  IF current_setting('bkkbn.skip_attach', true) = '1' OR v_year IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'cadres' THEN
    INSERT INTO public.period_cadres (period_year, cadre_id, name, phone, address, cadre_type)
    VALUES (v_year, NEW.id, NEW.name, NEW.phone, NEW.address, NEW.cadre_type)
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.period_teams (period_year, team_id, team_number, description)
    VALUES (v_year, NEW.id, NEW.team_number, NEW.description)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['periods', 'period_cadres', 'period_teams', 'period_officials', 'period_families'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t || '_set_updated_at', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['period_cadres', 'period_teams', 'period_officials', 'period_families', 'acceptors', 'sub_kb_records', 'tpk_assistance_records'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.period_guard_row()', t || '_period_guard', t);
  END LOOP;
END;
$$;

CREATE TRIGGER sub_family_records_period_attach
  AFTER INSERT ON public.sub_family_records
  FOR EACH ROW EXECUTE FUNCTION public.period_attach_family();

CREATE TRIGGER sub_kb_records_period_attach
  AFTER INSERT ON public.sub_kb_records
  FOR EACH ROW EXECUTE FUNCTION public.period_attach_kb();

CREATE TRIGGER cadres_period_attach
  AFTER INSERT ON public.cadres
  FOR EACH ROW EXECUTE FUNCTION public.period_attach_personnel();

CREATE TRIGGER tpk_teams_period_attach
  AFTER INSERT ON public.tpk_teams
  FOR EACH ROW EXECUTE FUNCTION public.period_attach_personnel();

-- ============================================================================
-- 6. Hak akses
-- ============================================================================

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['periods', 'areas', 'period_cadres', 'period_teams', 'officials', 'period_officials', 'period_families'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING ((SELECT public.is_administrator()))', t || '_admin_select', t);
  END LOOP;
END;
$$;

REVOKE ALL ON TABLE public.period_family_view FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.period_family_view TO anon, authenticated;

-- ============================================================================
-- 7. Fungsi pengelolaan periode untuk administrator
-- ============================================================================

CREATE OR REPLACE FUNCTION public.period_require_admin()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_administrator() THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_put_cadre(p_year integer, p_item jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := regexp_replace(btrim(coalesce(p_item ->> 'name', '')), '\s+', ' ', 'g');
  v_cadre uuid := nullif(p_item ->> 'cadre_id', '')::uuid;
  v_area uuid := public.period_ensure_area(p_item ->> 'rt', p_item ->> 'lk');
  v_phone text := nullif(btrim(coalesce(p_item ->> 'phone', '')), '');
  v_address text := nullif(btrim(coalesce(p_item ->> 'address', '')), '');
  v_type text := coalesce(nullif(btrim(coalesce(p_item ->> 'cadre_type', '')), ''), 'Sub PPKBD');
  v_signature text;
  v_holder text;
BEGIN
  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama kader wajib diisi.' USING ERRCODE = 'P0001';
  END IF;
  IF v_cadre IS NULL THEN
    SELECT c.id INTO v_cadre FROM public.cadres c
    WHERE public.period_normalize_name(c.name) = public.period_normalize_name(v_name)
       OR EXISTS (SELECT 1 FROM public.period_cadres pc WHERE pc.cadre_id = c.id AND public.period_normalize_name(pc.name) = public.period_normalize_name(v_name))
    ORDER BY c.deleted_at NULLS FIRST, c.created_at
    LIMIT 1;
    IF v_cadre IS NOT NULL AND EXISTS (SELECT 1 FROM public.period_cadres WHERE period_year = p_year AND cadre_id = v_cadre) THEN
      RAISE EXCEPTION 'Kader % sudah terdaftar pada periode %.', v_name, p_year USING ERRCODE = 'P0001';
    END IF;
    IF v_cadre IS NULL THEN
      PERFORM set_config('bkkbn.skip_attach', '1', true);
      INSERT INTO public.cadres (name, phone, address, cadre_type, rt_number, environment)
      VALUES (v_name, v_phone, v_address, v_type,
        nullif(public.period_normalize_rt(p_item ->> 'rt'), ''),
        nullif(public.period_normalize_lk(p_item ->> 'lk'), ''))
      RETURNING id INTO v_cadre;
      PERFORM set_config('bkkbn.skip_attach', '', true);
    END IF;
  END IF;

  IF v_area IS NOT NULL THEN
    SELECT name INTO v_holder FROM public.period_cadres
    WHERE period_year = p_year AND area_id = v_area AND cadre_id <> v_cadre;
    IF v_holder IS NOT NULL THEN
      RAISE EXCEPTION 'Wilayah % sudah dipegang oleh %.',
        public.area_label(public.period_normalize_rt(p_item ->> 'rt'), public.period_normalize_lk(p_item ->> 'lk')),
        v_holder USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT signature_path INTO v_signature FROM public.period_cadres
  WHERE cadre_id = v_cadre AND period_year <> p_year
  ORDER BY (period_year < p_year) DESC, abs(period_year - p_year)
  LIMIT 1;

  INSERT INTO public.period_cadres (period_year, cadre_id, name, phone, address, cadre_type, area_id, signature_path)
  VALUES (p_year, v_cadre, v_name, v_phone, v_address, v_type, v_area, v_signature)
  ON CONFLICT (period_year, cadre_id) DO UPDATE SET
    name = EXCLUDED.name,
    phone = EXCLUDED.phone,
    address = EXCLUDED.address,
    cadre_type = EXCLUDED.cadre_type,
    area_id = EXCLUDED.area_id;
  RETURN v_cadre;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_put_team(p_year integer, p_item jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_number text := btrim(regexp_replace(btrim(coalesce(p_item ->> 'team_number', '')), '^tim\s+', '', 'i'));
  v_team uuid := nullif(p_item ->> 'team_id', '')::uuid;
  v_description text := nullif(btrim(coalesce(p_item ->> 'description', '')), '');
BEGIN
  IF v_number = '' THEN
    RAISE EXCEPTION 'Nomor tim wajib diisi.' USING ERRCODE = 'P0001';
  END IF;
  IF v_team IS NULL THEN
    SELECT id INTO v_team FROM public.tpk_teams
    WHERE public.period_normalize_name(team_number) = public.period_normalize_name(v_number)
    ORDER BY is_active DESC, created_at
    LIMIT 1;
    IF v_team IS NOT NULL AND EXISTS (SELECT 1 FROM public.period_teams WHERE period_year = p_year AND team_id = v_team) THEN
      RAISE EXCEPTION 'Tim % sudah terdaftar pada periode %.', v_number, p_year USING ERRCODE = 'P0001';
    END IF;
    IF v_team IS NULL THEN
      PERFORM set_config('bkkbn.skip_attach', '1', true);
      INSERT INTO public.tpk_teams (team_number, description) VALUES (v_number, v_description)
      RETURNING id INTO v_team;
      PERFORM set_config('bkkbn.skip_attach', '', true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM public.period_teams WHERE period_year = p_year AND team_number = v_number AND team_id <> v_team) THEN
    RAISE EXCEPTION 'Nomor tim % sudah dipakai pada periode %.', v_number, p_year USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.period_teams (period_year, team_id, team_number, description)
  VALUES (p_year, v_team, v_number, v_description)
  ON CONFLICT (period_year, team_id) DO UPDATE SET
    team_number = EXCLUDED.team_number,
    description = EXCLUDED.description;
  RETURN v_team;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_put_official(p_year integer, p_role text, p_item jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := regexp_replace(btrim(coalesce(p_item ->> 'name', '')), '\s+', ' ', 'g');
  v_official uuid := nullif(p_item ->> 'official_id', '')::uuid;
  v_position text := coalesce(nullif(btrim(coalesce(p_item ->> 'position', '')), ''), upper(p_role));
  v_nip text := nullif(btrim(coalesce(p_item ->> 'nip', '')), '');
  v_current public.period_officials%ROWTYPE;
  v_signature text;
BEGIN
  IF p_role NOT IN ('ppkbd', 'plkb') THEN
    RAISE EXCEPTION 'Jabatan tidak dikenal.' USING ERRCODE = 'P0001';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama % wajib diisi.', upper(p_role) USING ERRCODE = 'P0001';
  END IF;
  IF v_official IS NULL THEN
    SELECT o.id INTO v_official FROM public.officials o
    WHERE public.period_normalize_name(o.name) = public.period_normalize_name(v_name)
       OR EXISTS (SELECT 1 FROM public.period_officials po WHERE po.official_id = o.id AND public.period_normalize_name(po.name) = public.period_normalize_name(v_name))
    ORDER BY o.created_at
    LIMIT 1;
    IF v_official IS NULL THEN
      INSERT INTO public.officials (name) VALUES (v_name) RETURNING id INTO v_official;
    END IF;
  END IF;

  SELECT * INTO v_current FROM public.period_officials WHERE period_year = p_year AND role = p_role;
  IF FOUND AND v_current.official_id = v_official THEN
    v_signature := v_current.signature_path;
  ELSE
    SELECT signature_path INTO v_signature FROM public.period_officials
    WHERE official_id = v_official AND period_year <> p_year
    ORDER BY (period_year < p_year) DESC, abs(period_year - p_year)
    LIMIT 1;
  END IF;

  INSERT INTO public.period_officials (period_year, role, official_id, name, position, nip, signature_path)
  VALUES (p_year, p_role, v_official, v_name, v_position, v_nip, v_signature)
  ON CONFLICT (period_year, role) DO UPDATE SET
    official_id = EXCLUDED.official_id,
    name = EXCLUDED.name,
    position = EXCLUDED.position,
    nip = EXCLUDED.nip,
    signature_path = EXCLUDED.signature_path;
  RETURN v_official;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_period(p_year integer, p_source_year integer, p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
BEGIN
  PERFORM public.period_require_admin();
  IF p_year IS NULL OR p_year < 1900 OR p_year > 2200 THEN
    RAISE EXCEPTION 'Tahun periode tidak valid.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.periods WHERE year = p_year) THEN
    RAISE EXCEPTION 'Periode % sudah ada.', p_year USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.periods WHERE year = p_source_year) THEN
    RAISE EXCEPTION 'Periode sumber tidak ditemukan.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.periods (year, source_year) VALUES (p_year, p_source_year);

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'cadres', '[]'::jsonb)) LOOP
    PERFORM public.period_put_cadre(p_year, v_item);
  END LOOP;
  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_payload -> 'teams', '[]'::jsonb)) LOOP
    PERFORM public.period_put_team(p_year, v_item);
  END LOOP;
  IF jsonb_typeof(p_payload -> 'ppkbd') = 'object' THEN
    PERFORM public.period_put_official(p_year, 'ppkbd', p_payload -> 'ppkbd');
  END IF;
  IF jsonb_typeof(p_payload -> 'plkb') = 'object' THEN
    PERFORM public.period_put_official(p_year, 'plkb', p_payload -> 'plkb');
  END IF;

  INSERT INTO public.period_families (period_year, family_id, area_id)
  SELECT p_year, family_id, area_id FROM public.period_families WHERE period_year = p_source_year;

  PERFORM public.period_fill_kb(p_year);

  RETURN jsonb_build_object('ok', true, 'year', p_year);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_activate_period(p_year integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.period_require_admin();
  IF NOT EXISTS (SELECT 1 FROM public.periods WHERE year = p_year) THEN
    RAISE EXCEPTION 'Periode % tidak ditemukan.', p_year USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.periods SET is_active = false WHERE is_active AND year <> p_year;
  UPDATE public.periods SET is_active = true, is_locked = false WHERE year = p_year;
  UPDATE public.periods SET is_locked = true WHERE year < p_year AND NOT is_locked;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_period_lock(p_year integer, p_locked boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.period_require_admin();
  IF p_locked AND EXISTS (SELECT 1 FROM public.periods WHERE year = p_year AND is_active) THEN
    RAISE EXCEPTION 'Periode aktif tidak dapat dikunci.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.periods SET is_locked = p_locked WHERE year = p_year;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode % tidak ditemukan.', p_year USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_period_personnel(p_year integer, p_kind text, p_item jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM public.period_require_admin();
  PERFORM public.period_assert_open(p_year);
  CASE p_kind
    WHEN 'cadre' THEN v_id := public.period_put_cadre(p_year, p_item);
    WHEN 'team' THEN v_id := public.period_put_team(p_year, p_item);
    WHEN 'ppkbd', 'plkb' THEN v_id := public.period_put_official(p_year, p_kind, p_item);
    ELSE RAISE EXCEPTION 'Jenis personel tidak dikenal.' USING ERRCODE = 'P0001';
  END CASE;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_period_personnel(p_year integer, p_kind text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.period_require_admin();
  PERFORM public.period_assert_open(p_year);
  IF p_kind = 'cadre' THEN
    IF EXISTS (SELECT 1 FROM public.acceptors WHERE period_year = p_year AND cadre_id = p_id)
      OR EXISTS (SELECT 1 FROM public.tpk_assistance_records WHERE cadre_id = p_id AND extract(year FROM reporting_date) = p_year) THEN
      RAISE EXCEPTION 'Kader ini masih dipakai pada data akseptor atau TPK periode %.', p_year USING ERRCODE = 'P0001';
    END IF;
    DELETE FROM public.period_cadres WHERE period_year = p_year AND cadre_id = p_id;
  ELSIF p_kind = 'team' THEN
    IF EXISTS (SELECT 1 FROM public.tpk_assistance_records WHERE team_id = p_id AND extract(year FROM reporting_date) = p_year) THEN
      RAISE EXCEPTION 'Tim ini masih dipakai pada data pendampingan TPK periode %.', p_year USING ERRCODE = 'P0001';
    END IF;
    DELETE FROM public.period_teams WHERE period_year = p_year AND team_id = p_id;
  ELSIF p_kind IN ('ppkbd', 'plkb') THEN
    DELETE FROM public.period_officials WHERE period_year = p_year AND role = p_kind;
  ELSE
    RAISE EXCEPTION 'Jenis personel tidak dikenal.' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_period_signature(p_year integer, p_kind text, p_id uuid, p_path text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.period_require_admin();
  PERFORM public.period_assert_open(p_year);
  IF p_kind = 'cadre' THEN
    UPDATE public.period_cadres SET signature_path = nullif(p_path, '') WHERE period_year = p_year AND cadre_id = p_id;
  ELSIF p_kind IN ('ppkbd', 'plkb') THEN
    UPDATE public.period_officials SET signature_path = nullif(p_path, '') WHERE period_year = p_year AND role = p_kind;
  ELSE
    RAISE EXCEPTION 'Jenis penanda tangan tidak dikenal.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Penanda tangan tidak ditemukan pada periode %.', p_year USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_add_area(p_rt text, p_lk text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM public.period_require_admin();
  v_id := public.period_ensure_area(p_rt, p_lk);
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Isi RT atau LK.' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_family(p_id uuid, p_year integer, p_payload jsonb, p_area_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.sub_family_records%ROWTYPE;
  v_id uuid := p_id;
BEGIN
  PERFORM public.period_require_admin();
  PERFORM public.period_assert_open(p_year);
  v_row := jsonb_populate_record(NULL::public.sub_family_records, p_payload);

  IF v_id IS NULL THEN
    PERFORM set_config('bkkbn.period_year', p_year::text, true);
    INSERT INTO public.sub_family_records (
      husband_name, wife_name, wife_birth_date, family_card_number, nik_husband, nik_wife, address, is_pus, notes
    ) VALUES (
      v_row.husband_name, v_row.wife_name, v_row.wife_birth_date, v_row.family_card_number,
      v_row.nik_husband, v_row.nik_wife, v_row.address, coalesce(v_row.is_pus, true), v_row.notes
    ) RETURNING id INTO v_id;
    PERFORM set_config('bkkbn.period_year', '', true);
    UPDATE public.period_families SET area_id = p_area_id WHERE family_id = v_id AND period_year >= p_year;
    PERFORM public.period_fill_kb(p_year, v_id);
  ELSE
    UPDATE public.sub_family_records SET
      husband_name = v_row.husband_name,
      wife_name = v_row.wife_name,
      wife_birth_date = v_row.wife_birth_date,
      family_card_number = v_row.family_card_number,
      nik_husband = v_row.nik_husband,
      nik_wife = v_row.nik_wife,
      address = v_row.address,
      is_pus = coalesce(v_row.is_pus, true),
      notes = v_row.notes
    WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data tidak ditemukan.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.period_families (period_year, family_id, area_id)
    VALUES (p_year, v_id, p_area_id)
    ON CONFLICT (period_year, family_id) DO UPDATE SET area_id = EXCLUDED.area_id;
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_period_area_summary(p_year integer)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.period_require_admin();
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('area_id', s.area_id, 'families', s.total))
    FROM (
      SELECT area_id, count(*) AS total FROM public.period_families
      WHERE period_year = p_year GROUP BY area_id
    ) s
  ), '[]'::jsonb);
END;
$$;

-- ============================================================================
-- 8. Akses publik dibatasi pada periode aktif
-- ============================================================================

CREATE OR REPLACE FUNCTION public.public_module_table(p_module text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_module
    WHEN 'tpk' THEN 'tpk_assistance_records'
    WHEN 'acceptors' THEN 'acceptors'
    WHEN 'families' THEN 'sub_family_records'
    WHEN 'kb' THEN 'sub_kb_records'
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.public_module_columns(p_module text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_module
    WHEN 'tpk' THEN '{
      "team_id": null, "cadre_id": null, "reporting_date": null, "target": 150,
      "target_count": null, "at_risk_count": null, "assisted_count": null,
      "intervention": 2000, "frequency": 150, "funding_source": 200,
      "assistance_actor": 200, "data_source": 200, "notes": 2000}'::jsonb
    WHEN 'acceptors' THEN '{
      "cadre_id": null, "acceptor_name": 150, "nik": 32, "phone": 30, "age": null,
      "children_count": null, "husband_name": 150, "contraceptive_method": 100,
      "installation_location": 200, "installation_date": null}'::jsonb
    WHEN 'families' THEN '{
      "area_id": 36, "husband_name": 150, "wife_name": 150, "wife_birth_date": null,
      "family_card_number": 32, "nik_husband": 32, "nik_wife": 32, "address": 500,
      "is_pus": null, "notes": 2000}'::jsonb
    WHEN 'kb' THEN '{
      "family_id": null, "report_year": null, "pus_age_group": 50,
      "jan": 2, "feb": 2, "mar": 2, "apr": 2, "mei": 2, "jun": 2,
      "jul": 2, "ags": 2, "sep": 2, "okt": 2, "nov": 2, "des": 2,
      "reason_not_kb": 10, "counseling": 1000, "notes": 2000}'::jsonb
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.public_row_json(p_module text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
  v_result jsonb;
BEGIN
  CASE p_module
    WHEN 'tpk' THEN
      SELECT to_jsonb(r) || jsonb_build_object(
        'team', jsonb_build_object('team_number', t.team_number),
        'cadre', jsonb_build_object('name', c.name)
      )
      INTO v_result
      FROM public.tpk_assistance_records r
      LEFT JOIN public.period_teams t ON t.period_year = v_year AND t.team_id = r.team_id
      LEFT JOIN public.period_cadres c ON c.period_year = v_year AND c.cadre_id = r.cadre_id
      WHERE r.id = p_id AND extract(year FROM r.reporting_date) = v_year;
    WHEN 'acceptors' THEN
      SELECT to_jsonb(r) || jsonb_build_object('cadre', jsonb_build_object('name', c.name))
      INTO v_result
      FROM public.acceptors r
      LEFT JOIN public.period_cadres c ON c.period_year = v_year AND c.cadre_id = r.cadre_id
      WHERE r.id = p_id AND r.period_year = v_year;
    WHEN 'families' THEN
      SELECT to_jsonb(v) || jsonb_build_object(
        'cadre', jsonb_build_object('name', v.cadre_name),
        'area', jsonb_build_object('label', v.area_label),
        'kb_id', (SELECT k.id FROM public.sub_kb_records k WHERE k.family_id = v.id AND k.report_year = v_year)
      )
      INTO v_result
      FROM public.period_family_view v
      WHERE v.id = p_id AND v.period_year = v_year;
    WHEN 'kb' THEN
      SELECT to_jsonb(r) || jsonb_build_object(
        'family', jsonb_build_object(
          'husband_name', v.husband_name,
          'wife_name', v.wife_name,
          'wife_birth_date', v.wife_birth_date,
          'rt_number', v.area_rt,
          'environment', v.area_environment,
          'area_label', v.area_label,
          'cadre_id', v.cadre_id,
          'cadre', jsonb_build_object('name', v.cadre_name)
        )
      )
      INTO v_result
      FROM public.sub_kb_records r
      JOIN public.period_family_view v ON v.id = r.family_id AND v.period_year = v_year
      WHERE r.id = p_id AND r.report_year = v_year;
    ELSE
      v_result := NULL;
  END CASE;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_list_records(
  p_module text,
  p_search text DEFAULT NULL,
  p_cadre_id uuid DEFAULT NULL,
  p_year integer DEFAULT NULL,
  p_parent_id uuid DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25,
  p_client_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
  v_search text;
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 100000);
  v_size integer := least(greatest(coalesce(p_page_size, 25), 1), 100);
  v_ids uuid[];
  v_total bigint;
  v_rows jsonb;
BEGIN
  IF public.public_module_table(p_module) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Modul tidak dikenal.');
  END IF;
  IF NOT public.public_consume_limit(p_client_key, 'read', 600, 20000) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.');
  END IF;

  v_search := nullif(btrim(left(coalesce(p_search, ''), 80)), '');
  IF v_search IS NOT NULL THEN
    v_search := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  WITH source AS (
    SELECT r.id, r.reporting_date::text AS sort_key, r.cadre_id,
      concat_ws(' ', t.team_number, c.name, r.target, r.intervention, r.frequency,
        r.funding_source, r.assistance_actor, r.data_source, r.notes) AS haystack
    FROM public.tpk_assistance_records r
    LEFT JOIN public.period_teams t ON t.period_year = v_year AND t.team_id = r.team_id
    LEFT JOIN public.period_cadres c ON c.period_year = v_year AND c.cadre_id = r.cadre_id
    WHERE p_module = 'tpk' AND extract(year FROM r.reporting_date) = v_year
    UNION ALL
    SELECT r.id, lower(r.acceptor_name), r.cadre_id,
      concat_ws(' ', c.name, r.acceptor_name, r.nik, r.phone, r.husband_name,
        r.contraceptive_method, r.installation_location)
    FROM public.acceptors r
    LEFT JOIN public.period_cadres c ON c.period_year = v_year AND c.cadre_id = r.cadre_id
    WHERE p_module = 'acceptors' AND r.period_year = v_year
    UNION ALL
    SELECT v.id, lower(v.wife_name), v.cadre_id,
      concat_ws(' ', v.cadre_name, v.husband_name, v.wife_name, v.family_card_number,
        v.nik_husband, v.nik_wife, v.address, v.area_label, v.notes)
    FROM public.period_family_view v
    WHERE p_module = 'families' AND v.period_year = v_year
    UNION ALL
    SELECT r.id, lower(v.wife_name), v.cadre_id,
      concat_ws(' ', v.cadre_name, v.husband_name, v.wife_name, v.area_label,
        r.pus_age_group, r.counseling, r.notes, r.reason_not_kb)
    FROM public.sub_kb_records r
    JOIN public.period_family_view v ON v.id = r.family_id AND v.period_year = v_year
    WHERE p_module = 'kb' AND r.report_year = v_year
  ),
  filtered AS (
    SELECT * FROM source
    WHERE (v_search IS NULL OR haystack ILIKE v_search)
      AND (p_cadre_id IS NULL OR cadre_id = p_cadre_id)
  ),
  ordered AS (
    SELECT id, count(*) OVER () AS total,
      row_number() OVER (
        ORDER BY
          CASE WHEN p_module = 'tpk' THEN sort_key END DESC NULLS LAST,
          CASE WHEN p_module <> 'tpk' THEN sort_key END ASC NULLS LAST,
          id
      ) AS position
    FROM filtered
  )
  SELECT
    coalesce(array_agg(id ORDER BY position) FILTER (
      WHERE position > (v_page - 1) * v_size AND position <= v_page * v_size
    ), ARRAY[]::uuid[]),
    coalesce(max(total), 0)
  INTO v_ids, v_total
  FROM ordered;

  SELECT coalesce(jsonb_agg(public.public_row_json(p_module, item.id) ORDER BY item.position), '[]'::jsonb)
  INTO v_rows
  FROM unnest(v_ids) WITH ORDINALITY AS item(id, position);

  RETURN jsonb_build_object(
    'ok', true,
    'rows', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_size,
    'period_year', v_year
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_reference_options(p_client_key text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
BEGIN
  IF NOT public.public_consume_limit(p_client_key, 'read', 600, 20000) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'period_year', v_year,
    'cadres', coalesce((
      SELECT jsonb_agg(jsonb_build_object('value', cadre_id, 'label', name) ORDER BY name, cadre_id)
      FROM public.period_cadres WHERE period_year = v_year
    ), '[]'::jsonb),
    'tpk_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('value', team_id, 'label', 'Tim ' || team_number) ORDER BY team_number, team_id)
      FROM public.period_teams WHERE period_year = v_year
    ), '[]'::jsonb),
    'areas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'value', a.id,
        'label', public.area_label(a.rt_number, a.environment),
        'cadre', c.name
      ) ORDER BY a.environment, a.rt_number)
      FROM public.areas a
      LEFT JOIN public.period_cadres c ON c.period_year = v_year AND c.area_id = a.id
    ), '[]'::jsonb),
    'sub_family_records', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'value', v.id,
        'label', concat_ws(' · ', v.husband_name || ' / ' || v.wife_name, v.area_label,
          CASE WHEN v.cadre_name IS NOT NULL THEN 'Kader ' || v.cadre_name END)
      ) ORDER BY v.wife_name, v.id)
      FROM public.period_family_view v WHERE v.period_year = v_year
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_identity_label(p_module text, p_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_label text;
BEGIN
  CASE p_module
    WHEN 'tpk' THEN
      SELECT coalesce(nullif(btrim(r.target), ''), 'Tim ' || t.team_number)
      INTO v_label
      FROM public.tpk_assistance_records r
      JOIN public.period_teams t ON t.team_id = r.team_id AND t.period_year = extract(year FROM r.reporting_date)
      WHERE r.id = p_id;
    WHEN 'acceptors' THEN
      SELECT acceptor_name INTO v_label FROM public.acceptors WHERE id = p_id;
    WHEN 'families' THEN
      SELECT wife_name INTO v_label FROM public.sub_family_records WHERE id = p_id;
    WHEN 'kb' THEN
      SELECT f.wife_name INTO v_label
      FROM public.sub_kb_records r
      JOIN public.sub_family_records f ON f.id = r.family_id
      WHERE r.id = p_id;
    ELSE
      v_label := NULL;
  END CASE;
  RETURN v_label;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_reference_allowed(
  p_module text,
  p_payload jsonb,
  p_existing jsonb
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
  v_id text;
BEGIN
  v_id := nullif(p_payload ->> 'cadre_id', '');
  IF v_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.period_cadres WHERE period_year = v_year AND cadre_id = v_id::uuid
  ) THEN
    RETURN false;
  END IF;

  v_id := nullif(p_payload ->> 'team_id', '');
  IF v_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.period_teams WHERE period_year = v_year AND team_id = v_id::uuid
  ) THEN
    RETURN false;
  END IF;

  v_id := nullif(p_payload ->> 'family_id', '');
  IF p_module = 'kb' AND v_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.period_families WHERE period_year = v_year AND family_id = v_id::uuid
  ) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_save_record(
  p_module text,
  p_id uuid,
  p_payload jsonb,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_confirmation text DEFAULT NULL,
  p_confirmed boolean DEFAULT false,
  p_client_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_table text := public.public_module_table(p_module);
  v_year integer := public.active_period_year();
  v_error text;
  v_payload jsonb;
  v_existing jsonb;
  v_label text;
  v_id uuid;
  v_columns text;
  v_assignments text;
  v_area uuid;
  v_has_area boolean := false;
BEGIN
  IF v_table IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Modul tidak dikenal.');
  END IF;
  IF NOT public.public_consume_limit(p_client_key, 'write', 40, 1500) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak penyimpanan dalam waktu singkat. Silakan coba lagi beberapa menit lagi.');
  END IF;

  IF p_module = 'kb' AND jsonb_typeof(p_payload) = 'object' THEN
    p_payload := p_payload || jsonb_build_object('report_year', v_year);
  END IF;

  v_error := public.public_check_payload(p_module, p_payload);
  IF v_error IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', v_error);
  END IF;

  v_payload := public.public_clean_payload(p_module, p_payload);

  IF p_module = 'tpk' THEN
    IF extract(year FROM (v_payload ->> 'reporting_date')::date) <> v_year THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Tanggal pelaporan harus berada pada periode ' || v_year || '.');
    END IF;
    v_payload := v_payload || jsonb_build_object(
      'target_count', coalesce(nullif(v_payload -> 'target_count', 'null'::jsonb), '0'::jsonb),
      'at_risk_count', coalesce(nullif(v_payload -> 'at_risk_count', 'null'::jsonb), '0'::jsonb),
      'assisted_count', coalesce(nullif(v_payload -> 'assisted_count', 'null'::jsonb), '0'::jsonb)
    );
  END IF;

  IF p_module = 'acceptors' THEN
    v_payload := v_payload || jsonb_build_object('period_year', v_year);
  END IF;

  IF p_module = 'families' THEN
    IF NOT v_payload ? 'is_pus' OR v_payload -> 'is_pus' = 'null'::jsonb THEN
      v_payload := v_payload || '{"is_pus": true}'::jsonb;
    END IF;
    IF v_payload ? 'area_id' THEN
      v_has_area := true;
      IF v_payload ->> 'area_id' IS NOT NULL THEN
        IF (v_payload ->> 'area_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          RETURN jsonb_build_object('ok', false, 'message', 'Wilayah RT/LK tidak valid.');
        END IF;
        v_area := (v_payload ->> 'area_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.areas WHERE id = v_area) THEN
          RETURN jsonb_build_object('ok', false, 'message', 'Wilayah RT/LK tidak ditemukan.');
        END IF;
      END IF;
      v_payload := v_payload - 'area_id';
    END IF;
  END IF;

  SELECT string_agg(quote_ident(key), ', ' ORDER BY key),
        string_agg(format('%I = source.%I', key, key), ', ' ORDER BY key)
  INTO v_columns, v_assignments
  FROM jsonb_object_keys(v_payload) AS key;

  IF v_columns IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Tidak ada data yang dapat disimpan.');
  END IF;

  IF p_id IS NOT NULL THEN
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE t.id = $1 FOR UPDATE', v_table)
      INTO v_existing USING p_id;
    IF v_existing IS NULL OR public.public_row_json(p_module, p_id) IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Data tidak ditemukan pada periode aktif.');
    END IF;
    IF coalesce(p_confirmed, false) IS NOT TRUE THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Centang pernyataan konfirmasi sebelum menyimpan perubahan.');
    END IF;
    v_label := public.public_identity_label(p_module, p_id);
    IF v_label IS NULL
      OR lower(regexp_replace(btrim(coalesce(p_confirmation, '')), '\s+', ' ', 'g'))
        <> lower(regexp_replace(btrim(v_label), '\s+', ' ', 'g')) THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Konfirmasi identitas tidak sesuai dengan data yang akan diubah.');
    END IF;
    IF p_expected_updated_at IS NULL
      OR (v_existing ->> 'updated_at')::timestamptz IS DISTINCT FROM p_expected_updated_at THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Data ini sudah berubah sejak halaman dibuka. Muat ulang halaman lalu periksa kembali sebelum mengubahnya.');
    END IF;
  END IF;

  IF NOT public.public_reference_allowed(p_module, v_payload, v_existing) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Data terkait yang dipilih tidak tersedia pada periode aktif.');
  END IF;

  BEGIN
    IF p_id IS NULL THEN
      EXECUTE format(
        'INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I, $1) AS source RETURNING id',
        v_table, v_columns, v_columns, v_table
      ) INTO v_id USING v_payload;
      IF p_module = 'families' THEN
        UPDATE public.period_families SET area_id = v_area WHERE family_id = v_id AND period_year >= v_year;
        PERFORM public.period_fill_kb(v_year, v_id);
      END IF;
    ELSE
      IF p_module = 'kb' THEN
        SELECT string_agg(format('%I = source.%I', key, key), ', ' ORDER BY key)
        INTO v_assignments
        FROM jsonb_object_keys(v_payload) AS key
        WHERE key NOT IN ('family_id', 'report_year');
      END IF;
      IF v_assignments IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Tidak ada data yang dapat diubah.');
      END IF;
      EXECUTE format(
        'UPDATE public.%I AS target SET %s FROM jsonb_populate_record(NULL::public.%I, $1) AS source WHERE target.id = $2 RETURNING target.id',
        v_table, v_assignments, v_table
      ) INTO v_id USING v_payload, p_id;
      IF p_module = 'families' AND v_has_area THEN
        UPDATE public.period_families SET area_id = v_area WHERE family_id = v_id AND period_year = v_year;
      END IF;
    END IF;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Data dengan nilai yang sama sudah tersimpan. Keluarga ini mungkin sudah memiliki catatan kesertaan KB untuk periode ini.');
    WHEN foreign_key_violation THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Data terkait yang dipilih tidak ditemukan.');
    WHEN check_violation OR not_null_violation THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Ada nilai yang tidak sesuai ketentuan. Periksa kembali isian formulir.');
    WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Format salah satu nilai tidak valid.');
    WHEN raise_exception THEN
      RETURN jsonb_build_object('ok', false, 'message', SQLERRM);
  END;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.public_report_dataset(p_client_key text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year integer := public.active_period_year();
BEGIN
  IF NOT public.public_consume_limit(p_client_key, 'report', 120, 3000) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan laporan. Silakan coba lagi beberapa menit lagi.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'period_year', v_year,
    'report_settings', (
      SELECT to_jsonb(s) - 'id' - 'created_at' - 'updated_at'
      FROM public.report_settings s LIMIT 1
    ),
    'periods', jsonb_build_array(jsonb_build_object('year', v_year, 'is_active', true, 'is_locked', false)),
    'areas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'rt_number', rt_number, 'environment', environment)) FROM public.areas), '[]'::jsonb),
    'period_cadres', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'period_year', period_year, 'cadre_id', cadre_id, 'name', name,
        'area_id', area_id, 'signature_path', signature_path
      )) FROM public.period_cadres WHERE period_year = v_year
    ), '[]'::jsonb),
    'period_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'period_year', period_year, 'team_id', team_id, 'team_number', team_number))
      FROM public.period_teams WHERE period_year = v_year
    ), '[]'::jsonb),
    'period_officials', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'period_year', period_year, 'role', role, 'name', name,
        'position', position, 'nip', nip, 'signature_path', signature_path
      )) FROM public.period_officials WHERE period_year = v_year
    ), '[]'::jsonb),
    'period_families', coalesce((
      SELECT jsonb_agg(jsonb_build_object('period_year', period_year, 'family_id', family_id, 'area_id', area_id))
      FROM public.period_families WHERE period_year = v_year
    ), '[]'::jsonb),
    'signature_settings', '[]'::jsonb,
    'cadres', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.cadre_id, 'name', c.name, 'rt_number', a.rt_number, 'environment', a.environment))
      FROM public.period_cadres c LEFT JOIN public.areas a ON a.id = c.area_id
      WHERE c.period_year = v_year
    ), '[]'::jsonb),
    'tpk_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', team_id, 'team_number', team_number))
      FROM public.period_teams WHERE period_year = v_year
    ), '[]'::jsonb),
    'tpk_assistance_records', coalesce((
      SELECT jsonb_agg(to_jsonb(r)) FROM public.tpk_assistance_records r WHERE extract(year FROM r.reporting_date) = v_year
    ), '[]'::jsonb),
    'acceptors', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.acceptors r WHERE r.period_year = v_year), '[]'::jsonb),
    'sub_family_records', coalesce((
      SELECT jsonb_agg(to_jsonb(f) || jsonb_build_object('cadre_id', v.cadre_id, 'rt_number', v.area_rt, 'environment', v.area_environment))
      FROM public.sub_family_records f
      JOIN public.period_family_view v ON v.id = f.id AND v.period_year = v_year
    ), '[]'::jsonb),
    'sub_kb_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_kb_records r WHERE r.report_year = v_year), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_signature_visible(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.period_officials
    WHERE period_year = public.active_period_year() AND signature_path = p_name
  ) OR EXISTS (
    SELECT 1 FROM public.period_cadres
    WHERE period_year = public.active_period_year() AND signature_path = p_name
  );
$$;

-- ============================================================================
-- 9. Hak eksekusi
-- ============================================================================

REVOKE ALL ON FUNCTION
  public.active_period_year(),
  public.period_normalize_name(text),
  public.period_normalize_rt(text),
  public.period_normalize_lk(text),
  public.area_label(text, text),
  public.period_ensure_area(text, text),
  public.period_age_group(date, integer),
  public.period_fill_kb(integer, uuid),
  public.period_assert_open(integer),
  public.period_guard_row(),
  public.period_attach_family(),
  public.period_attach_kb(),
  public.period_attach_personnel(),
  public.period_require_admin(),
  public.period_put_cadre(integer, jsonb),
  public.period_put_team(integer, jsonb),
  public.period_put_official(integer, text, jsonb),
  public.admin_create_period(integer, integer, jsonb),
  public.admin_activate_period(integer),
  public.admin_set_period_lock(integer, boolean),
  public.admin_save_period_personnel(integer, text, jsonb),
  public.admin_remove_period_personnel(integer, text, uuid),
  public.admin_set_period_signature(integer, text, uuid, text),
  public.admin_add_area(text, text),
  public.admin_save_family(uuid, integer, jsonb, uuid),
  public.admin_period_area_summary(integer)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.active_period_year(),
  public.area_label(text, text),
  public.admin_create_period(integer, integer, jsonb),
  public.admin_activate_period(integer),
  public.admin_set_period_lock(integer, boolean),
  public.admin_save_period_personnel(integer, text, jsonb),
  public.admin_remove_period_personnel(integer, text, uuid),
  public.admin_set_period_signature(integer, text, uuid, text),
  public.admin_add_area(text, text),
  public.admin_save_family(uuid, integer, jsonb, uuid),
  public.admin_period_area_summary(integer)
TO anon, authenticated;

COMMIT;
