-- Menambahkan RT dan Lingkungan (LK) pada master data kader.
-- Nilai ini dipakai untuk mengisi keterangan Lingkungan dan Nomor RT pada laporan per kader.

ALTER TABLE public.cadres
  ADD COLUMN IF NOT EXISTS rt_number text,
  ADD COLUMN IF NOT EXISTS environment text;

ALTER TABLE public.cadres
  DROP CONSTRAINT IF EXISTS cadres_rt_number_length,
  DROP CONSTRAINT IF EXISTS cadres_environment_length;

ALTER TABLE public.cadres
  ADD CONSTRAINT cadres_rt_number_length CHECK (rt_number IS NULL OR char_length(rt_number) <= 20),
  ADD CONSTRAINT cadres_environment_length CHECK (environment IS NULL OR char_length(environment) <= 150);

COMMENT ON COLUMN public.cadres.rt_number IS 'Nomor RT wilayah kerja kader. Dipakai pada laporan.';
COMMENT ON COLUMN public.cadres.environment IS 'Lingkungan (LK) wilayah kerja kader. Dipakai pada laporan.';

-- Laporan publik membaca kader melalui fungsi ini, sehingga RT dan Lingkungan ikut disertakan.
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
    'sub_kb_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.sub_kb_records r), '[]'::jsonb),
    'children', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.children r), '[]'::jsonb),
    'child_growth_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.child_growth_records r), '[]'::jsonb),
    'pregnancy_records', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.pregnancy_records r), '[]'::jsonb),
    'pregnancy_checkups', coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM public.pregnancy_checkups r), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.public_report_dataset(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_report_dataset(text) TO anon, authenticated;
