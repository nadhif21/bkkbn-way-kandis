-- Menghapus fitur arsip laporan.
-- Bucket reports tidak lagi dapat diakses dari aplikasi.
-- Bucket tersebut dapat dihapus melalui menu Storage di dashboard Supabase.

BEGIN;

DROP TABLE IF EXISTS public.report_archives;

DROP POLICY IF EXISTS reports_admin_select ON storage.objects;
DROP POLICY IF EXISTS reports_admin_insert ON storage.objects;
DROP POLICY IF EXISTS reports_pin_select ON storage.objects;
DROP POLICY IF EXISTS reports_pin_insert ON storage.objects;

NOTIFY pgrst, 'reload schema';

COMMIT;
