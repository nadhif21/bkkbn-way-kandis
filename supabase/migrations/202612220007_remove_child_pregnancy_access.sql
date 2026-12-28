-- Menutup akses publik ke pendataan Baduta/Balita dan Ibu Hamil beserta riwayatnya.
-- Data yang sudah tersimpan di tabel tidak dihapus oleh migration ini.
-- Migration yang sudah diterapkan tidak diubah.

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

REVOKE ALL ON FUNCTION public.public_module_table(text) FROM PUBLIC, anon, authenticated;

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
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.public_reference_options(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_reference_options(text) TO anon, authenticated;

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
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'rt_number', to_jsonb(c) -> 'rt_number',
        'environment', to_jsonb(c) -> 'environment'
      )) FROM public.cadres c
    ), '[]'::jsonb),
    'tpk_teams', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'team_number', team_number)) FROM public.tpk_teams
    ), '[]'::jsonb),
    'tpk_assistance_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.tpk_assistance_records r), '[]'::jsonb),
    'acceptors', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.acceptors r), '[]'::jsonb),
    'sub_family_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_family_records r), '[]'::jsonb),
    'sub_kb_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_kb_records r), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.public_report_dataset(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_report_dataset(text) TO anon, authenticated;
