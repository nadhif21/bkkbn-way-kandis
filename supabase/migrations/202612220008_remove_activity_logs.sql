-- Menghapus log aktivitas secara menyeluruh.
-- Fungsi login PIN, logout, perubahan PIN, dan penyimpanan data publik
-- tidak lagi menulis ke activity_logs.
-- Tabel activity_logs beserta isinya dihapus.
-- Migration yang sudah diterapkan tidak diubah.

CREATE OR REPLACE FUNCTION public.admin_pin_login(p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
v_row public.admin_pin%ROWTYPE;
v_token text;
BEGIN
SELECT * INTO v_row FROM public.admin_pin WHERE id FOR UPDATE;
IF NOT FOUND THEN
  RETURN jsonb_build_object('ok', false, 'message', 'PIN administrator belum diatur.');
END IF;

IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
  RETURN jsonb_build_object(
    'ok', false,
    'message', 'Terlalu banyak percobaan PIN yang salah. Coba lagi setelah ' ||
      to_char(v_row.locked_until AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') || ' WIB.'
  );
END IF;

IF p_pin IS NULL OR p_pin !~ '^\d{4}$'
  OR public.admin_pin_hash(v_row.pin_salt, p_pin) <> v_row.pin_hash THEN
  UPDATE public.admin_pin
  SET failed_attempts = CASE
        WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1
        ELSE failed_attempts + 1
      END,
      locked_until = CASE
        WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1 ELSE failed_attempts + 1 END) >= 5
          THEN now() + interval '15 minutes'
        ELSE NULL
      END
  WHERE id;
  RETURN jsonb_build_object('ok', false, 'message', 'PIN salah.');
END IF;

UPDATE public.admin_pin SET failed_attempts = 0, locked_until = NULL WHERE id;

DELETE FROM public.admin_pin_sessions WHERE expires_at <= now();

v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

INSERT INTO public.admin_pin_sessions (token_hash, expires_at)
VALUES (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), now() + interval '12 hours');


RETURN jsonb_build_object('ok', true, 'token', v_token, 'expires_at', now() + interval '12 hours');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_pin_logout()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
v_token text := public.admin_request_token();
BEGIN
IF v_token IS NULL OR NOT public.admin_pin_session_valid() THEN
  RETURN;
END IF;
DELETE FROM public.admin_pin_sessions
WHERE token_hash = encode(sha256(convert_to(v_token, 'UTF8')), 'hex');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_pin_change(p_current_pin text, p_new_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
v_row public.admin_pin%ROWTYPE;
v_salt text;
v_token text := public.admin_request_token();
BEGIN
IF NOT public.is_administrator() THEN
  RETURN jsonb_build_object('ok', false, 'message', 'Sesi administrator tidak valid. Silakan masuk kembali.');
END IF;
IF p_new_pin IS NULL OR p_new_pin !~ '^\d{4}$' THEN
  RETURN jsonb_build_object('ok', false, 'message', 'PIN baru harus terdiri dari 4 angka.');
END IF;

SELECT * INTO v_row FROM public.admin_pin WHERE id FOR UPDATE;
IF p_current_pin IS NULL OR public.admin_pin_hash(v_row.pin_salt, p_current_pin) <> v_row.pin_hash THEN
  RETURN jsonb_build_object('ok', false, 'message', 'PIN saat ini salah.');
END IF;

v_salt := replace(gen_random_uuid()::text, '-', '');
UPDATE public.admin_pin
SET pin_salt = v_salt,
    pin_hash = public.admin_pin_hash(v_salt, p_new_pin),
    failed_attempts = 0,
    locked_until = NULL,
    updated_at = now()
WHERE id;

DELETE FROM public.admin_pin_sessions
WHERE v_token IS NULL
   OR token_hash <> encode(sha256(convert_to(v_token, 'UTF8')), 'hex');


RETURN jsonb_build_object('ok', true);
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


  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

DROP TABLE IF EXISTS public.activity_logs;
