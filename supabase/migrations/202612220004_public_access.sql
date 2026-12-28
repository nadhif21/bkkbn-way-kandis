  -- Akses publik terbatas untuk pengunjung tanpa login.
  -- Migration ini dijalankan setelah 202612220003_legacy_snapshot_storage.sql.
  -- Pengunjung hanya dapat membaca, menambah, dan mengubah data modul pendataan
  -- melalui fungsi SECURITY DEFINER. Hak langsung pada tabel tidak diberikan.
  -- Pengunjung tidak dapat menghapus data, mengelola master data, profil,
  -- pengaturan, arsip, log aktivitas, atau berkas sumber migrasi.

  BEGIN;

  -- ============================================================================
  -- 1. Pembatasan frekuensi permintaan publik
  -- ============================================================================

  CREATE TABLE public.public_request_limits (
    bucket_key text NOT NULL,
    window_start timestamptz NOT NULL,
    request_count integer NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket_key, window_start)
  );

  ALTER TABLE public.public_request_limits ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.public_request_limits FROM PUBLIC, anon, authenticated;

  CREATE INDEX public_request_limits_window_idx
    ON public.public_request_limits (window_start);

  CREATE OR REPLACE FUNCTION public.public_consume_limit(
    p_client_key text,
    p_action text,
    p_client_limit integer,
    p_global_limit integer
  )
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  DECLARE
    v_window timestamptz := date_trunc('hour', now())
      + floor(extract(minute FROM now()) / 10) * interval '10 minutes';
    v_client text;
    v_count integer;
    v_global integer;
  BEGIN
    v_client := encode(sha256(convert_to(coalesce(nullif(p_client_key, ''), 'unknown'), 'UTF8')), 'hex');

    INSERT INTO public.public_request_limits (bucket_key, window_start, request_count)
    VALUES (p_action || ':' || v_client, v_window, 1)
    ON CONFLICT (bucket_key, window_start)
    DO UPDATE SET request_count = public.public_request_limits.request_count + 1
    RETURNING request_count INTO v_count;

    INSERT INTO public.public_request_limits (bucket_key, window_start, request_count)
    VALUES (p_action || ':global', v_window, 1)
    ON CONFLICT (bucket_key, window_start)
    DO UPDATE SET request_count = public.public_request_limits.request_count + 1
    RETURNING request_count INTO v_global;

    DELETE FROM public.public_request_limits
    WHERE window_start < now() - interval '1 day';

    RETURN v_count <= p_client_limit AND v_global <= p_global_limit;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.public_consume_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;

  -- ============================================================================
  -- 2. Definisi modul publik dan validasi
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
      WHEN 'children' THEN 'children'
      WHEN 'child-growth' THEN 'child_growth_records'
      WHEN 'pregnancies' THEN 'pregnancy_records'
      WHEN 'pregnancy-checkups' THEN 'pregnancy_checkups'
      ELSE NULL
    END;
  $$;

  REVOKE ALL ON FUNCTION public.public_module_table(text) FROM PUBLIC, anon, authenticated;

  -- Kolom yang boleh ditulis pengunjung, dengan batas panjang teks.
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
        "cadre_id": null, "husband_name": 150, "wife_name": 150, "wife_birth_date": null,
        "family_card_number": 32, "nik_husband": 32, "nik_wife": 32, "address": 500,
        "environment": 150, "rt_number": 20, "is_pus": null, "notes": 2000}'::jsonb
      WHEN 'kb' THEN '{
        "family_id": null, "report_year": null, "pus_age_group": 50,
        "jan": 2, "feb": 2, "mar": 2, "apr": 2, "mei": 2, "jun": 2,
        "jul": 2, "ags": 2, "sep": 2, "okt": 2, "nov": 2, "des": 2,
        "reason_not_kb": 10, "counseling": 1000, "notes": 2000}'::jsonb
      WHEN 'children' THEN '{
        "child_name": 150, "nik": 32, "gender": 1, "birth_date": null, "birth_place": 150,
        "father_name": 150, "mother_name": 150, "address": 500, "environment": 150,
        "rt_number": 20, "cadre_id": null, "notes": 2000}'::jsonb
      WHEN 'child-growth' THEN '{
        "child_id": null, "measurement_date": null, "weight_kg": null, "height_cm": null,
        "head_circumference_cm": null, "notes": 2000, "recorded_by": null}'::jsonb
      WHEN 'pregnancies' THEN '{
        "mother_name": 150, "nik": 32, "birth_date": null, "husband_name": 150,
        "address": 500, "environment": 150, "rt_number": 20, "pregnancy_number": null,
        "children_count": null, "pregnancy_start_date": null, "estimated_delivery_date": null,
        "cadre_id": null, "status": 20, "notes": 2000}'::jsonb
      WHEN 'pregnancy-checkups' THEN '{
        "pregnancy_id": null, "checkup_date": null, "gestational_age_weeks": null,
        "weight_kg": null, "systolic_pressure": null, "diastolic_pressure": null,
        "assistance_description": 2000, "notes": 2000, "recorded_by": null}'::jsonb
      ELSE NULL
    END;
  $$;

  REVOKE ALL ON FUNCTION public.public_module_columns(text) FROM PUBLIC, anon, authenticated;

  CREATE OR REPLACE FUNCTION public.public_check_payload(p_module text, p_payload jsonb)
  RETURNS text
  LANGUAGE plpgsql
  STABLE
  SET search_path = ''
  AS $$
  DECLARE
    v_columns jsonb := public.public_module_columns(p_module);
    v_key text;
    v_value jsonb;
    v_limit integer;
    v_required text[];
    v_uuid_columns text[] := ARRAY['team_id', 'cadre_id', 'family_id', 'child_id', 'pregnancy_id', 'recorded_by'];
    v_date_columns text[] := ARRAY[
      'reporting_date', 'installation_date', 'wife_birth_date', 'birth_date',
      'measurement_date', 'pregnancy_start_date', 'estimated_delivery_date', 'checkup_date'
    ];
    v_month text;
  BEGIN
    IF v_columns IS NULL THEN
      RETURN 'Modul tidak dikenal.';
    END IF;
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
      RETURN 'Data yang dikirim tidak valid.';
    END IF;
    IF pg_column_size(p_payload) > 20000 THEN
      RETURN 'Data yang dikirim terlalu besar.';
    END IF;

    FOR v_key, v_value IN SELECT key, value FROM jsonb_each(p_payload) LOOP
      IF NOT v_columns ? v_key THEN
        RETURN 'Ada kolom yang tidak dapat diubah melalui halaman publik.';
      END IF;
      IF jsonb_typeof(v_value) NOT IN ('string', 'number', 'boolean', 'null') THEN
        RETURN 'Format salah satu nilai tidak valid.';
      END IF;
      v_limit := (v_columns ->> v_key)::integer;
      IF v_limit IS NOT NULL AND jsonb_typeof(v_value) = 'string' AND length(v_value #>> '{}') > v_limit THEN
        RETURN 'Ada isian yang melebihi panjang maksimum.';
      END IF;
      IF v_key = ANY (v_uuid_columns)
        AND jsonb_typeof(v_value) = 'string'
        AND btrim(v_value #>> '{}') <> ''
        AND (v_value #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN 'Pilihan data terkait tidak valid.';
      END IF;
      IF v_key = ANY (v_date_columns)
        AND jsonb_typeof(v_value) = 'string'
        AND btrim(v_value #>> '{}') <> ''
        AND (v_value #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RETURN 'Format tanggal tidak valid.';
      END IF;
    END LOOP;

    v_required := CASE p_module
      WHEN 'tpk' THEN ARRAY['team_id', 'reporting_date']
      WHEN 'acceptors' THEN ARRAY['acceptor_name']
      WHEN 'families' THEN ARRAY['husband_name', 'wife_name']
      WHEN 'kb' THEN ARRAY['family_id', 'report_year']
      WHEN 'children' THEN ARRAY['child_name', 'birth_date']
      WHEN 'child-growth' THEN ARRAY['child_id', 'measurement_date']
      WHEN 'pregnancies' THEN ARRAY['mother_name', 'status']
      WHEN 'pregnancy-checkups' THEN ARRAY['pregnancy_id', 'checkup_date']
    END;

    FOREACH v_key IN ARRAY v_required LOOP
      IF coalesce(btrim(p_payload ->> v_key), '') = '' THEN
        RETURN 'Ada kolom wajib yang belum diisi.';
      END IF;
    END LOOP;

    IF p_module = 'kb' THEN
      FOREACH v_month IN ARRAY ARRAY['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'] LOOP
        IF coalesce(btrim(p_payload ->> v_month), '') <> ''
          AND (p_payload ->> v_month) NOT IN ('I', 'OW', 'OP', 'IP', 'S', 'P', 'K') THEN
          RETURN 'Kode KB bulanan tidak sesuai daftar kode yang berlaku.';
        END IF;
      END LOOP;
      IF coalesce(btrim(p_payload ->> 'reason_not_kb'), '') <> ''
        AND (p_payload ->> 'reason_not_kb') NOT IN ('HAMIL', 'IAS', 'IAT', 'TIA') THEN
        RETURN 'Alasan tidak KB tidak sesuai daftar yang berlaku.';
      END IF;
    END IF;

    IF p_module = 'children'
      AND coalesce(p_payload ->> 'gender', '') <> ''
      AND (p_payload ->> 'gender') NOT IN ('L', 'P') THEN
      RETURN 'Jenis kelamin tidak valid.';
    END IF;

    IF p_module = 'pregnancies' THEN
      IF (p_payload ->> 'status') NOT IN ('hamil', 'melahirkan', 'selesai', 'lainnya') THEN
        RETURN 'Status kehamilan tidak valid.';
      END IF;
      IF coalesce(p_payload ->> 'pregnancy_start_date', '') <> ''
        AND coalesce(p_payload ->> 'estimated_delivery_date', '') <> ''
        AND (p_payload ->> 'estimated_delivery_date') < (p_payload ->> 'pregnancy_start_date') THEN
        RETURN 'Perkiraan tanggal persalinan tidak boleh mendahului tanggal mulai kehamilan.';
      END IF;
    END IF;

    IF p_module = 'pregnancy-checkups'
      AND coalesce(p_payload ->> 'systolic_pressure', '') <> ''
      AND coalesce(p_payload ->> 'diastolic_pressure', '') <> ''
      AND (p_payload ->> 'systolic_pressure') ~ '^\d+$'
      AND (p_payload ->> 'diastolic_pressure') ~ '^\d+$'
      AND (p_payload ->> 'diastolic_pressure')::integer >= (p_payload ->> 'systolic_pressure')::integer THEN
      RETURN 'Tekanan diastolik harus lebih kecil dari tekanan sistolik.';
    END IF;

    RETURN NULL;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.public_check_payload(text, jsonb) FROM PUBLIC, anon, authenticated;

  -- Membuang nilai kosong menjadi NULL agar kolom opsional tersimpan kosong.
  CREATE OR REPLACE FUNCTION public.public_clean_payload(p_module text, p_payload jsonb)
  RETURNS jsonb
  LANGUAGE sql
  IMMUTABLE
  SET search_path = ''
  AS $$
    SELECT coalesce(
      jsonb_object_agg(
        entry.key,
        CASE
          WHEN jsonb_typeof(entry.value) = 'string' AND btrim(entry.value #>> '{}') = '' THEN 'null'::jsonb
          WHEN jsonb_typeof(entry.value) = 'string' THEN to_jsonb(btrim(entry.value #>> '{}'))
          ELSE entry.value
        END
      ),
      '{}'::jsonb
    )
    FROM jsonb_each(p_payload) AS entry
    WHERE public.public_module_columns(p_module) ? entry.key;
  $$;

  REVOKE ALL ON FUNCTION public.public_clean_payload(text, jsonb) FROM PUBLIC, anon, authenticated;

  -- ============================================================================
  -- 3. Pembacaan data publik
  -- ============================================================================

  CREATE OR REPLACE FUNCTION public.public_row_json(p_module text, p_id uuid)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  DECLARE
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
        LEFT JOIN public.tpk_teams t ON t.id = r.team_id
        LEFT JOIN public.cadres c ON c.id = r.cadre_id
        WHERE r.id = p_id;
      WHEN 'acceptors' THEN
        SELECT to_jsonb(r) || jsonb_build_object('cadre', jsonb_build_object('name', c.name))
        INTO v_result
        FROM public.acceptors r
        LEFT JOIN public.cadres c ON c.id = r.cadre_id
        WHERE r.id = p_id;
      WHEN 'families' THEN
        SELECT to_jsonb(r) || jsonb_build_object('cadre', jsonb_build_object('name', c.name))
        INTO v_result
        FROM public.sub_family_records r
        LEFT JOIN public.cadres c ON c.id = r.cadre_id
        WHERE r.id = p_id;
      WHEN 'kb' THEN
        SELECT to_jsonb(r) || jsonb_build_object(
          'family', jsonb_build_object(
            'husband_name', f.husband_name,
            'wife_name', f.wife_name,
            'wife_birth_date', f.wife_birth_date,
            'rt_number', f.rt_number,
            'environment', f.environment,
            'cadre_id', f.cadre_id,
            'cadre', jsonb_build_object('name', c.name)
          )
        )
        INTO v_result
        FROM public.sub_kb_records r
        JOIN public.sub_family_records f ON f.id = r.family_id
        LEFT JOIN public.cadres c ON c.id = f.cadre_id
        WHERE r.id = p_id;
      WHEN 'children' THEN
        SELECT to_jsonb(r) || jsonb_build_object('cadre', jsonb_build_object('name', c.name))
        INTO v_result
        FROM public.children r
        LEFT JOIN public.cadres c ON c.id = r.cadre_id
        WHERE r.id = p_id;
      WHEN 'child-growth' THEN
        SELECT to_jsonb(r) || jsonb_build_object(
          'child', jsonb_build_object('child_name', ch.child_name),
          'recorder', jsonb_build_object('name', c.name)
        )
        INTO v_result
        FROM public.child_growth_records r
        JOIN public.children ch ON ch.id = r.child_id
        LEFT JOIN public.cadres c ON c.id = r.recorded_by
        WHERE r.id = p_id;
      WHEN 'pregnancies' THEN
        SELECT to_jsonb(r) || jsonb_build_object('cadre', jsonb_build_object('name', c.name))
        INTO v_result
        FROM public.pregnancy_records r
        LEFT JOIN public.cadres c ON c.id = r.cadre_id
        WHERE r.id = p_id;
      WHEN 'pregnancy-checkups' THEN
        SELECT to_jsonb(r) || jsonb_build_object(
          'pregnancy', jsonb_build_object('mother_name', p.mother_name),
          'recorder', jsonb_build_object('name', c.name)
        )
        INTO v_result
        FROM public.pregnancy_checkups r
        JOIN public.pregnancy_records p ON p.id = r.pregnancy_id
        LEFT JOIN public.cadres c ON c.id = r.recorded_by
        WHERE r.id = p_id;
      ELSE
        v_result := NULL;
    END CASE;
    RETURN v_result;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.public_row_json(text, uuid) FROM PUBLIC, anon, authenticated;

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
    v_search text;
    v_page integer := greatest(coalesce(p_page, 1), 1);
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

    v_page := least(v_page, 100000);
    v_search := nullif(btrim(left(coalesce(p_search, ''), 80)), '');
    IF v_search IS NOT NULL THEN
      v_search := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    END IF;

    WITH source AS (
      SELECT r.id, r.reporting_date::text AS sort_key, r.cadre_id,
        concat_ws(' ', t.team_number, c.name, r.target, r.intervention, r.frequency,
          r.funding_source, r.assistance_actor, r.data_source, r.notes) AS haystack,
        NULL::uuid AS parent_id, NULL::integer AS year_value
      FROM public.tpk_assistance_records r
      LEFT JOIN public.tpk_teams t ON t.id = r.team_id
      LEFT JOIN public.cadres c ON c.id = r.cadre_id
      WHERE p_module = 'tpk'
      UNION ALL
      SELECT r.id, lower(r.acceptor_name), r.cadre_id,
        concat_ws(' ', c.name, r.acceptor_name, r.nik, r.phone, r.husband_name,
          r.contraceptive_method, r.installation_location),
        NULL, NULL
      FROM public.acceptors r
      LEFT JOIN public.cadres c ON c.id = r.cadre_id
      WHERE p_module = 'acceptors'
      UNION ALL
      SELECT r.id, lower(r.wife_name), r.cadre_id,
        concat_ws(' ', c.name, r.husband_name, r.wife_name, r.family_card_number,
          r.nik_husband, r.nik_wife, r.address, r.environment, r.rt_number, r.notes),
        NULL, NULL
      FROM public.sub_family_records r
      LEFT JOIN public.cadres c ON c.id = r.cadre_id
      WHERE p_module = 'families'
      UNION ALL
      SELECT r.id, lower(f.wife_name), f.cadre_id,
        concat_ws(' ', c.name, f.husband_name, f.wife_name, f.rt_number, f.environment,
          r.pus_age_group, r.counseling, r.notes, r.reason_not_kb),
        NULL, r.report_year
      FROM public.sub_kb_records r
      JOIN public.sub_family_records f ON f.id = r.family_id
      LEFT JOIN public.cadres c ON c.id = f.cadre_id
      WHERE p_module = 'kb'
      UNION ALL
      SELECT r.id, lower(r.child_name), r.cadre_id,
        concat_ws(' ', c.name, r.child_name, r.nik, r.father_name, r.mother_name,
          r.address, r.environment, r.rt_number, r.birth_place, r.notes),
        NULL, NULL
      FROM public.children r
      LEFT JOIN public.cadres c ON c.id = r.cadre_id
      WHERE p_module = 'children'
      UNION ALL
      SELECT r.id, r.measurement_date::text, r.recorded_by,
        concat_ws(' ', ch.child_name, c.name, r.notes),
        r.child_id, NULL
      FROM public.child_growth_records r
      JOIN public.children ch ON ch.id = r.child_id
      LEFT JOIN public.cadres c ON c.id = r.recorded_by
      WHERE p_module = 'child-growth'
      UNION ALL
      SELECT r.id, lower(r.mother_name), r.cadre_id,
        concat_ws(' ', c.name, r.mother_name, r.nik, r.husband_name, r.address,
          r.environment, r.rt_number, r.status, r.notes),
        NULL, NULL
      FROM public.pregnancy_records r
      LEFT JOIN public.cadres c ON c.id = r.cadre_id
      WHERE p_module = 'pregnancies'
      UNION ALL
      SELECT r.id, r.checkup_date::text, r.recorded_by,
        concat_ws(' ', p.mother_name, c.name, r.assistance_description, r.notes),
        r.pregnancy_id, NULL
      FROM public.pregnancy_checkups r
      JOIN public.pregnancy_records p ON p.id = r.pregnancy_id
      LEFT JOIN public.cadres c ON c.id = r.recorded_by
      WHERE p_module = 'pregnancy-checkups'
    ),
    filtered AS (
      SELECT *
      FROM source
      WHERE (v_search IS NULL OR haystack ILIKE v_search)
        AND (p_cadre_id IS NULL OR cadre_id = p_cadre_id)
        AND (p_year IS NULL OR p_module <> 'kb' OR year_value = p_year)
        AND (p_parent_id IS NULL OR parent_id = p_parent_id)
    ),
    ordered AS (
      SELECT id, count(*) OVER () AS total,
        row_number() OVER (
          ORDER BY
            CASE WHEN p_module IN ('tpk', 'child-growth', 'pregnancy-checkups') THEN sort_key END DESC NULLS LAST,
            CASE WHEN p_module NOT IN ('tpk', 'child-growth', 'pregnancy-checkups') THEN sort_key END ASC NULLS LAST,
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
      'page_size', v_size
    );
  END;
  $$;

  CREATE OR REPLACE FUNCTION public.public_get_record(
    p_module text,
    p_id uuid,
    p_client_key text DEFAULT NULL
  )
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  DECLARE
    v_row jsonb;
  BEGIN
    IF public.public_module_table(p_module) IS NULL OR p_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Permintaan tidak valid.');
    END IF;
    IF NOT public.public_consume_limit(p_client_key, 'read', 600, 20000) THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.');
    END IF;
    v_row := public.public_row_json(p_module, p_id);
    IF v_row IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Data tidak ditemukan.');
    END IF;
    RETURN jsonb_build_object('ok', true, 'row', v_row);
  END;
  $$;

  -- Pilihan referensi hanya memuat identitas dan label yang diperlukan formulir.
  CREATE OR REPLACE FUNCTION public.public_reference_options(p_client_key text DEFAULT NULL)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  BEGIN
    IF NOT public.public_consume_limit(p_client_key, 'read', 600, 20000) THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'cadres', coalesce((
        SELECT jsonb_agg(jsonb_build_object('value', id, 'label', name) ORDER BY name, id)
        FROM public.cadres WHERE deleted_at IS NULL AND is_active
      ), '[]'::jsonb),
      'tpk_teams', coalesce((
        SELECT jsonb_agg(jsonb_build_object('value', id, 'label', 'Tim ' || team_number) ORDER BY team_number, id)
        FROM public.tpk_teams WHERE is_active
      ), '[]'::jsonb),
      'sub_family_records', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'value', f.id,
          'label', f.husband_name || ' / ' || f.wife_name
            || CASE WHEN f.rt_number IS NOT NULL AND f.rt_number <> '' THEN ' · RT ' || f.rt_number ELSE '' END
            || CASE WHEN c.name IS NOT NULL THEN ' · Kader ' || c.name ELSE '' END
        ) ORDER BY f.wife_name, f.id)
        FROM public.sub_family_records f
        LEFT JOIN public.cadres c ON c.id = f.cadre_id
      ), '[]'::jsonb),
      'children', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'value', id,
          'label', child_name || ' (lahir ' || to_char(birth_date, 'YYYY-MM-DD') || ')'
        ) ORDER BY child_name, id)
        FROM public.children
      ), '[]'::jsonb),
      'pregnancy_records', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'value', id,
          'label', mother_name || ' (' || status || ')'
        ) ORDER BY mother_name, id)
        FROM public.pregnancy_records
      ), '[]'::jsonb)
    );
  END;
  $$;

  -- ============================================================================
  -- 4. Penambahan dan perubahan data publik
  -- ============================================================================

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
        JOIN public.tpk_teams t ON t.id = r.team_id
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
      WHEN 'children' THEN
        SELECT child_name INTO v_label FROM public.children WHERE id = p_id;
      WHEN 'child-growth' THEN
        SELECT ch.child_name INTO v_label
        FROM public.child_growth_records r
        JOIN public.children ch ON ch.id = r.child_id
        WHERE r.id = p_id;
      WHEN 'pregnancies' THEN
        SELECT mother_name INTO v_label FROM public.pregnancy_records WHERE id = p_id;
      WHEN 'pregnancy-checkups' THEN
        SELECT p.mother_name INTO v_label
        FROM public.pregnancy_checkups r
        JOIN public.pregnancy_records p ON p.id = r.pregnancy_id
        WHERE r.id = p_id;
    END CASE;
    RETURN v_label;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.public_identity_label(text, uuid) FROM PUBLIC, anon, authenticated;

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
    v_id text;
  BEGIN
    v_id := nullif(p_payload ->> 'cadre_id', '');
    IF v_id IS NOT NULL AND v_id IS DISTINCT FROM (p_existing ->> 'cadre_id')
      AND NOT EXISTS (SELECT 1 FROM public.cadres WHERE id = v_id::uuid AND deleted_at IS NULL AND is_active) THEN
      RETURN false;
    END IF;

    v_id := nullif(p_payload ->> 'recorded_by', '');
    IF v_id IS NOT NULL AND v_id IS DISTINCT FROM (p_existing ->> 'recorded_by')
      AND NOT EXISTS (SELECT 1 FROM public.cadres WHERE id = v_id::uuid AND deleted_at IS NULL AND is_active) THEN
      RETURN false;
    END IF;

    v_id := nullif(p_payload ->> 'team_id', '');
    IF v_id IS NOT NULL AND v_id IS DISTINCT FROM (p_existing ->> 'team_id')
      AND NOT EXISTS (SELECT 1 FROM public.tpk_teams WHERE id = v_id::uuid AND is_active) THEN
      RETURN false;
    END IF;

    v_id := nullif(p_payload ->> 'family_id', '');
    IF p_module = 'kb' AND v_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.sub_family_records WHERE id = v_id::uuid) THEN
      RETURN false;
    END IF;

    v_id := nullif(p_payload ->> 'child_id', '');
    IF p_module = 'child-growth' AND v_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.children WHERE id = v_id::uuid) THEN
      RETURN false;
    END IF;

    v_id := nullif(p_payload ->> 'pregnancy_id', '');
    IF p_module = 'pregnancy-checkups' AND v_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.pregnancy_records WHERE id = v_id::uuid) THEN
      RETURN false;
    END IF;

    RETURN true;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.public_reference_allowed(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;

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
    v_error text;
    v_payload jsonb;
    v_existing jsonb;
    v_label text;
    v_id uuid;
    v_columns text;
    v_assignments text;
    v_updated_at timestamptz;
    v_singular text;
  BEGIN
    IF v_table IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Modul tidak dikenal.');
    END IF;

    IF NOT public.public_consume_limit(p_client_key, 'write', 40, 1500) THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak penyimpanan dalam waktu singkat. Silakan coba lagi beberapa menit lagi.');
    END IF;

    v_error := public.public_check_payload(p_module, p_payload);
    IF v_error IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'message', v_error);
    END IF;

    v_payload := public.public_clean_payload(p_module, p_payload);

    -- Nilai hitungan TPK wajib berupa angka; gunakan 0 jika kosong.
    IF p_module = 'tpk' THEN
      v_payload := v_payload || jsonb_build_object(
        'target_count', coalesce(v_payload -> 'target_count', '0'::jsonb),
        'at_risk_count', coalesce(v_payload -> 'at_risk_count', '0'::jsonb),
        'assisted_count', coalesce(v_payload -> 'assisted_count', '0'::jsonb)
      );
      IF v_payload -> 'target_count' = 'null'::jsonb THEN v_payload := jsonb_set(v_payload, '{target_count}', '0'); END IF;
      IF v_payload -> 'at_risk_count' = 'null'::jsonb THEN v_payload := jsonb_set(v_payload, '{at_risk_count}', '0'); END IF;
      IF v_payload -> 'assisted_count' = 'null'::jsonb THEN v_payload := jsonb_set(v_payload, '{assisted_count}', '0'); END IF;
    END IF;

    IF p_module = 'families' AND (NOT v_payload ? 'is_pus' OR v_payload -> 'is_pus' = 'null'::jsonb) THEN
      v_payload := v_payload || '{"is_pus": true}'::jsonb;
    END IF;

    v_singular := CASE p_module
      WHEN 'tpk' THEN 'catatan pendampingan'
      WHEN 'acceptors' THEN 'akseptor'
      WHEN 'families' THEN 'data keluarga'
      WHEN 'kb' THEN 'catatan kesertaan KB'
      WHEN 'children' THEN 'data anak'
      WHEN 'child-growth' THEN 'catatan pertumbuhan'
      WHEN 'pregnancies' THEN 'data ibu hamil'
      WHEN 'pregnancy-checkups' THEN 'catatan pemeriksaan'
    END;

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
      IF v_existing IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Data tidak ditemukan.');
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
      RETURN jsonb_build_object('ok', false, 'message', 'Data terkait yang dipilih tidak tersedia.');
    END IF;

    BEGIN
      IF p_id IS NULL THEN
        EXECUTE format(
          'INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I, $1) AS source RETURNING id',
          v_table, v_columns, v_columns, v_table
        ) INTO v_id USING v_payload;
      ELSE
        -- Relasi induk pada riwayat dan kesertaan KB tidak dipindahkan melalui halaman publik.
        IF p_module IN ('kb', 'child-growth', 'pregnancy-checkups') THEN
          SELECT string_agg(format('%I = source.%I', key, key), ', ' ORDER BY key)
          INTO v_assignments
          FROM jsonb_object_keys(v_payload) AS key
          WHERE key NOT IN ('family_id', 'child_id', 'pregnancy_id', 'report_year');
        END IF;
        IF v_assignments IS NULL THEN
          RETURN jsonb_build_object('ok', false, 'message', 'Tidak ada data yang dapat diubah.');
        END IF;
        EXECUTE format(
          'UPDATE public.%I AS target SET %s FROM jsonb_populate_record(NULL::public.%I, $1) AS source WHERE target.id = $2 RETURNING target.id, target.updated_at',
          v_table, v_assignments, v_table
        ) INTO v_id, v_updated_at USING v_payload, p_id;
      END IF;
    EXCEPTION
      WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Data dengan nilai yang sama sudah tersimpan. Keluarga ini mungkin sudah memiliki catatan kesertaan KB untuk tahun tersebut.');
      WHEN foreign_key_violation THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Data terkait yang dipilih tidak ditemukan.');
      WHEN check_violation OR not_null_violation THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Ada nilai yang tidak sesuai ketentuan. Periksa kembali isian formulir.');
      WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Format salah satu nilai tidak valid.');
    END;

    INSERT INTO public.activity_logs (user_id, action, table_name, record_id, description)
    VALUES (
      NULL,
      CASE WHEN p_id IS NULL THEN 'publik-tambah' ELSE 'publik-ubah' END,
      v_table,
      v_id,
      CASE WHEN p_id IS NULL
        THEN 'Pengunjung publik menambahkan ' || v_singular || '.'
        ELSE 'Pengunjung publik mengubah ' || v_singular || '.'
      END
    );

    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END;
  $$;

  -- ============================================================================
  -- 5. Data laporan publik
  -- ============================================================================

  CREATE OR REPLACE FUNCTION public.public_report_dataset(p_client_key text DEFAULT NULL)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  BEGIN
    IF NOT public.public_consume_limit(p_client_key, 'report', 120, 3000) THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Terlalu banyak permintaan laporan. Silakan coba lagi beberapa menit lagi.');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'report_settings', (
        SELECT to_jsonb(s) - 'id' - 'created_at' - 'updated_at'
        FROM public.report_settings s LIMIT 1
      ),
      'signature_settings', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'signer_type', signer_type,
          'signer_name', signer_name,
          'signer_position', signer_position,
          'storage_path', storage_path
        ))
        FROM public.signature_settings WHERE is_active
      ), '[]'::jsonb),
      'cadres', coalesce((
        SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name)) FROM public.cadres
      ), '[]'::jsonb),
      'tpk_teams', coalesce((
        SELECT jsonb_agg(jsonb_build_object('id', id, 'team_number', team_number)) FROM public.tpk_teams
      ), '[]'::jsonb),
      'tpk_assistance_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.tpk_assistance_records r), '[]'::jsonb),
      'acceptors', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.acceptors r), '[]'::jsonb),
      'sub_family_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_family_records r), '[]'::jsonb),
      'sub_kb_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_kb_records r), '[]'::jsonb),
      'children', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.children r), '[]'::jsonb),
      'child_growth_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.child_growth_records r), '[]'::jsonb),
      'pregnancy_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.pregnancy_records r), '[]'::jsonb),
      'pregnancy_checkups', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.pregnancy_checkups r), '[]'::jsonb)
    );
  END;
  $$;

  -- ============================================================================
  -- 6. Hak eksekusi fungsi publik
  -- ============================================================================

  REVOKE ALL ON FUNCTION public.public_list_records(text, text, uuid, integer, uuid, integer, integer, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.public_get_record(text, uuid, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.public_reference_options(text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.public_save_record(text, uuid, jsonb, timestamptz, text, boolean, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.public_report_dataset(text) FROM PUBLIC;

  GRANT EXECUTE ON FUNCTION public.public_list_records(text, text, uuid, integer, uuid, integer, integer, text) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.public_get_record(text, uuid, text) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.public_reference_options(text) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.public_save_record(text, uuid, jsonb, timestamptz, text, boolean, text) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.public_report_dataset(text) TO anon, authenticated;

  -- Gambar tanda tangan aktif dapat dibaca untuk dicantumkan pada laporan publik.
  -- Bucket tetap privat. Arsip laporan dan sumber migrasi tidak dapat dibaca pengunjung.
  CREATE OR REPLACE FUNCTION public.public_signature_visible(p_name text)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM public.signature_settings
      WHERE is_active AND storage_path = p_name
    );
  $$;

  REVOKE ALL ON FUNCTION public.public_signature_visible(text) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.public_signature_visible(text) TO anon, authenticated;

  DO $$
  BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
      EXECUTE 'DROP POLICY IF EXISTS signatures_public_active_select ON storage.objects';
      EXECUTE $policy$
        CREATE POLICY signatures_public_active_select
          ON storage.objects
          FOR SELECT
          TO anon, authenticated
          USING (bucket_id = 'signatures' AND public.public_signature_visible(name))
      $policy$;
    END IF;
  END;
  $$;

  COMMIT;
