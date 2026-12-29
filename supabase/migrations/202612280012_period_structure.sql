-- Struktur kepengurusan per periode.
-- 'legacy' memakai SUB PPKBD, Tim TPK, dan PPKBD.
-- 'pendamping' memakai KB dan Dalduk, Pendampingan KRS per orang, dan Ketua Tam.
-- Kader dan pendamping dapat memegang beberapa RT.

BEGIN;

ALTER TABLE public.periods
  ADD COLUMN structure text NOT NULL DEFAULT 'legacy',
  ADD CONSTRAINT periods_structure_value CHECK (structure IN ('legacy', 'pendamping'));

ALTER TABLE public.period_cadres ADD COLUMN area_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.period_teams ADD COLUMN area_ids uuid[] NOT NULL DEFAULT '{}';
UPDATE public.period_cadres SET area_ids = ARRAY[area_id] WHERE area_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.period_structure(p_year integer)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT structure FROM public.periods WHERE year = p_year), 'legacy');
$$;

CREATE OR REPLACE FUNCTION public.active_period_info()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object('year', year, 'structure', structure) FROM public.periods WHERE is_active LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.period_ensure_areas(p_rt text, p_lk text)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids uuid[] := '{}';
  v_part text;
  v_id uuid;
BEGIN
  FOREACH v_part IN ARRAY regexp_split_to_array(coalesce(p_rt, ''), '[/,;]') LOOP
    CONTINUE WHEN btrim(v_part) = '';
    v_id := public.period_ensure_area(v_part, p_lk);
    IF v_id IS NOT NULL AND NOT v_id = ANY (v_ids) THEN
      v_ids := v_ids || v_id;
    END IF;
  END LOOP;
  IF cardinality(v_ids) = 0 THEN
    v_id := public.period_ensure_area('', p_lk);
    IF v_id IS NOT NULL THEN v_ids := ARRAY[v_id]; END IF;
  END IF;
  RETURN v_ids;
END;
$$;

CREATE OR REPLACE FUNCTION public.period_areas_label(p_ids uuid[])
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(string_agg(public.area_label(g.rts, g.environment), ', ' ORDER BY g.environment), '')
  FROM (
    SELECT a.environment, string_agg(nullif(a.rt_number, ''), '/' ORDER BY a.rt_number) AS rts
    FROM public.areas a WHERE a.id = ANY (p_ids)
    GROUP BY a.environment
  ) g;
$$;

CREATE OR REPLACE FUNCTION public.period_team_label(p_year integer, p_value text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN public.period_structure(p_year) = 'pendamping' THEN p_value ELSE 'Tim ' || p_value END;
$$;

CREATE OR REPLACE FUNCTION public.period_team_option(p_year integer, p_value text, p_ids uuid[])
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT concat_ws(' · ', public.period_team_label(p_year, p_value), nullif(public.period_areas_label(p_ids), ''));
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
  v_areas uuid[] := public.period_ensure_areas(p_item ->> 'rt', p_item ->> 'lk');
  v_area uuid := v_areas[1];
  v_phone text := nullif(btrim(coalesce(p_item ->> 'phone', '')), '');
  v_address text := nullif(btrim(coalesce(p_item ->> 'address', '')), '');
  v_type text := coalesce(nullif(btrim(coalesce(p_item ->> 'cadre_type', '')), ''),
    CASE WHEN public.period_structure(p_year) = 'pendamping' THEN 'KB dan Dalduk' ELSE 'Sub PPKBD' END);
  v_signature text;
  v_holder record;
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
        (SELECT nullif(rt_number, '') FROM public.areas WHERE id = v_area),
        nullif(public.period_normalize_lk(p_item ->> 'lk'), ''))
      RETURNING id INTO v_cadre;
      PERFORM set_config('bkkbn.skip_attach', '', true);
    END IF;
  END IF;

  PERFORM 1 FROM public.periods WHERE year = p_year FOR UPDATE;
  SELECT pc.name, pc.area_ids INTO v_holder FROM public.period_cadres pc
  WHERE pc.period_year = p_year AND pc.cadre_id <> v_cadre AND pc.area_ids && v_areas
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Wilayah % sudah dipegang oleh %.',
      public.period_areas_label(ARRAY(SELECT unnest(v_holder.area_ids) INTERSECT SELECT unnest(v_areas))),
      v_holder.name USING ERRCODE = 'P0001';
  END IF;

  SELECT signature_path INTO v_signature FROM public.period_cadres
  WHERE cadre_id = v_cadre AND period_year <> p_year
  ORDER BY (period_year < p_year) DESC, abs(period_year - p_year)
  LIMIT 1;

  INSERT INTO public.period_cadres (period_year, cadre_id, name, phone, address, cadre_type, area_id, area_ids, signature_path)
  VALUES (p_year, v_cadre, v_name, v_phone, v_address, v_type, v_area, v_areas, v_signature)
  ON CONFLICT (period_year, cadre_id) DO UPDATE SET
    name = EXCLUDED.name,
    phone = EXCLUDED.phone,
    address = EXCLUDED.address,
    cadre_type = EXCLUDED.cadre_type,
    area_id = EXCLUDED.area_id,
    area_ids = EXCLUDED.area_ids;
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
  v_person boolean := public.period_structure(p_year) = 'pendamping';
  v_number text := CASE WHEN v_person
    THEN regexp_replace(btrim(coalesce(p_item ->> 'team_number', '')), '\s+', ' ', 'g')
    ELSE btrim(regexp_replace(btrim(coalesce(p_item ->> 'team_number', '')), '^tim\s+', '', 'i')) END;
  v_team uuid := nullif(p_item ->> 'team_id', '')::uuid;
  v_description text := nullif(btrim(coalesce(p_item ->> 'description', '')), '');
  v_areas uuid[] := CASE WHEN v_person THEN public.period_ensure_areas(p_item ->> 'rt', p_item ->> 'lk') ELSE '{}'::uuid[] END;
BEGIN
  IF v_number = '' THEN
    RAISE EXCEPTION '%', CASE WHEN v_person THEN 'Nama pendamping KRS wajib diisi.' ELSE 'Nomor tim wajib diisi.' END USING ERRCODE = 'P0001';
  END IF;
  IF v_team IS NULL THEN
    SELECT t.id INTO v_team FROM public.tpk_teams t
    WHERE public.period_normalize_name(t.team_number) = public.period_normalize_name(v_number)
       OR EXISTS (SELECT 1 FROM public.period_teams pt WHERE pt.team_id = t.id AND public.period_normalize_name(pt.team_number) = public.period_normalize_name(v_number))
    ORDER BY t.is_active DESC, t.created_at
    LIMIT 1;
    IF v_team IS NOT NULL AND EXISTS (SELECT 1 FROM public.period_teams WHERE period_year = p_year AND team_id = v_team) THEN
      RAISE EXCEPTION '% sudah terdaftar pada periode %.', public.period_team_label(p_year, v_number), p_year USING ERRCODE = 'P0001';
    END IF;
    IF v_team IS NULL THEN
      PERFORM set_config('bkkbn.skip_attach', '1', true);
      INSERT INTO public.tpk_teams (team_number, description) VALUES (v_number, v_description)
      RETURNING id INTO v_team;
      PERFORM set_config('bkkbn.skip_attach', '', true);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM public.period_teams WHERE period_year = p_year AND team_number = v_number AND team_id <> v_team) THEN
    RAISE EXCEPTION '% sudah dipakai pada periode %.', public.period_team_label(p_year, v_number), p_year USING ERRCODE = 'P0001';
  END IF;
  IF v_person AND EXISTS (SELECT 1 FROM public.period_teams WHERE period_year = p_year AND team_id <> v_team AND area_ids && v_areas) THEN
    RAISE EXCEPTION 'Wilayah tersebut sudah dipegang oleh pendamping KRS lain.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.period_teams (period_year, team_id, team_number, description, area_ids)
  VALUES (p_year, v_team, v_number, v_description, v_areas)
  ON CONFLICT (period_year, team_id) DO UPDATE SET
    team_number = EXCLUDED.team_number,
    description = EXCLUDED.description,
    area_ids = EXCLUDED.area_ids;
  RETURN v_team;
END;
$$;


CREATE OR REPLACE VIEW public.period_family_view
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
LEFT JOIN public.period_cadres pc ON pc.period_year = pf.period_year AND pf.area_id = ANY (pc.area_ids);

CREATE OR REPLACE FUNCTION public.period_put_official(p_year integer, p_role text, p_item jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := regexp_replace(btrim(coalesce(p_item ->> 'name', '')), '\s+', ' ', 'g');
  v_official uuid := nullif(p_item ->> 'official_id', '')::uuid;
  v_position text := coalesce(nullif(btrim(coalesce(p_item ->> 'position', '')), ''), CASE WHEN p_role = 'ppkbd' AND public.period_structure(p_year) = 'pendamping' THEN 'Ketua Tam' ELSE upper(p_role) END);
  v_nip text := nullif(btrim(coalesce(p_item ->> 'nip', '')), '');
  v_current public.period_officials%ROWTYPE;
  v_signature text;
BEGIN
  IF p_role NOT IN ('ppkbd', 'plkb') THEN
    RAISE EXCEPTION 'Jabatan tidak dikenal.' USING ERRCODE = 'P0001';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama % wajib diisi.', v_position USING ERRCODE = 'P0001';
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

  INSERT INTO public.periods (year, source_year, structure)
  VALUES (p_year, p_source_year, coalesce(nullif(p_payload ->> 'structure', ''), CASE WHEN p_year >= 2027 THEN 'pendamping' ELSE public.period_structure(p_source_year) END));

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
      RAISE EXCEPTION 'Data ini masih dipakai pada catatan pendampingan periode %.', p_year USING ERRCODE = 'P0001';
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
        'team', jsonb_build_object('team_number', t.team_number, 'label', public.period_team_label(v_year, t.team_number)),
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
    SELECT r.id, r.reporting_date::text AS sort_key, CASE WHEN public.period_structure(v_year) = 'pendamping' THEN r.team_id ELSE r.cadre_id END AS cadre_id,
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
    'period_year', v_year,
    'structure', public.period_structure(v_year)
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
    'structure', public.period_structure(v_year),
    'cadres', coalesce((
      SELECT jsonb_agg(jsonb_build_object('value', cadre_id, 'label', name) ORDER BY name, cadre_id)
      FROM public.period_cadres WHERE period_year = v_year
    ), '[]'::jsonb),
    'tpk_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('value', team_id, 'label', public.period_team_option(v_year, team_number, area_ids)) ORDER BY team_number, team_id)
      FROM public.period_teams WHERE period_year = v_year
    ), '[]'::jsonb),
    'areas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'value', a.id,
        'label', public.area_label(a.rt_number, a.environment),
        'cadre', c.name
      ) ORDER BY a.environment, a.rt_number)
      FROM public.areas a
      LEFT JOIN public.period_cadres c ON c.period_year = v_year AND a.id = ANY (c.area_ids)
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
      SELECT coalesce(nullif(btrim(r.target), ''), public.period_team_label(t.period_year, t.team_number))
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
    'periods', jsonb_build_array(jsonb_build_object('year', v_year, 'is_active', true, 'structure', public.period_structure(v_year))),
    'areas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'rt_number', rt_number, 'environment', environment)) FROM public.areas), '[]'::jsonb),
    'period_cadres', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'period_year', period_year, 'cadre_id', cadre_id, 'name', name,
        'area_id', area_id, 'area_ids', area_ids, 'signature_path', signature_path
      )) FROM public.period_cadres WHERE period_year = v_year
    ), '[]'::jsonb),
    'period_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'period_year', period_year, 'team_id', team_id, 'team_number', team_number, 'area_ids', area_ids))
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


REVOKE ALL ON FUNCTION
  public.period_structure(integer),
  public.active_period_info(),
  public.period_ensure_areas(text, text),
  public.period_areas_label(uuid[]),
  public.period_team_label(integer, text),
  public.period_team_option(integer, text, uuid[])
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.active_period_info() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
