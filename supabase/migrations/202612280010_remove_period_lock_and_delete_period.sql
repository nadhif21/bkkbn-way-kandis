-- Menghapus penguncian periode dan menambahkan penghapusan periode.

BEGIN;

CREATE OR REPLACE FUNCTION public.period_assert_open(p_year integer)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.periods WHERE year = p_year) THEN
    RAISE EXCEPTION 'Periode % belum dibuat.', p_year USING ERRCODE = 'P0001';
  END IF;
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
  FOR v_period IN SELECT year FROM public.periods WHERE year > v_year LOOP
    INSERT INTO public.period_families (period_year, family_id, area_id)
    VALUES (v_period.year, NEW.id, v_area)
    ON CONFLICT DO NOTHING;
    PERFORM public.period_fill_kb(v_period.year, NEW.id);
  END LOOP;
  RETURN NEW;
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
  PERFORM 1 FROM public.periods WHERE year = p_year FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode % tidak ditemukan.', p_year USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.periods SET is_active = false WHERE is_active AND year <> p_year;
  UPDATE public.periods SET is_active = true WHERE year = p_year;
  RETURN jsonb_build_object('ok', true);
END;
$$;

DROP FUNCTION public.admin_set_period_lock(integer, boolean);

ALTER TABLE public.periods
  DROP CONSTRAINT periods_active_unlocked,
  DROP COLUMN is_locked,
  DROP CONSTRAINT periods_source_year_fkey,
  ADD CONSTRAINT periods_source_year_fkey FOREIGN KEY (source_year) REFERENCES public.periods (year) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.admin_delete_period(p_year integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_active boolean;
  v_target integer;
  v_family record;
BEGIN
  PERFORM public.period_require_admin();

  SELECT is_active INTO v_active FROM public.periods WHERE year = p_year FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode % tidak ditemukan.', p_year USING ERRCODE = 'P0001';
  END IF;
  IF v_active THEN
    RAISE EXCEPTION 'Periode aktif tidak dapat dihapus. Aktifkan periode lain terlebih dahulu.' USING ERRCODE = 'P0001';
  END IF;

  v_target := public.active_period_year();
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Belum ada periode aktif.' USING ERRCODE = 'P0001';
  END IF;

  -- Keluarga yang hanya tercatat pada periode ini dipindahkan ke periode aktif.
  FOR v_family IN
    SELECT pf.family_id, pf.area_id
    FROM public.period_families pf
    WHERE pf.period_year = p_year
      AND NOT EXISTS (
        SELECT 1 FROM public.period_families other
        WHERE other.family_id = pf.family_id AND other.period_year <> p_year
      )
  LOOP
    INSERT INTO public.period_families (period_year, family_id, area_id)
    VALUES (v_target, v_family.family_id, v_family.area_id)
    ON CONFLICT DO NOTHING;
    PERFORM public.period_fill_kb(v_target, v_family.family_id);
  END LOOP;

  DELETE FROM public.sub_kb_records WHERE report_year = p_year;
  DELETE FROM public.acceptors WHERE period_year = p_year;
  DELETE FROM public.tpk_assistance_records
  WHERE reporting_date >= make_date(p_year, 1, 1) AND reporting_date < make_date(p_year + 1, 1, 1);
  DELETE FROM public.period_families WHERE period_year = p_year;
  DELETE FROM public.period_cadres WHERE period_year = p_year;
  DELETE FROM public.period_teams WHERE period_year = p_year;
  DELETE FROM public.period_officials WHERE period_year = p_year;
  DELETE FROM public.periods WHERE year = p_year;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_period(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_period(integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
