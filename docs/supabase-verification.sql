-- Pemeriksaan baca-saja untuk dijalankan pemilik proyek di Supabase SQL Editor.
-- Berkas ini tidak mengubah data maupun konfigurasi.

-- 1. Tabel aplikasi dan status RLS. Diharapkan 18 baris dengan rls_enabled = true setelah migration 005.
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 2. Foreign key pada schema public.
SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND connamespace = 'public'::regnamespace
ORDER BY 1, 2;

-- 3. Constraint CHECK dan UNIQUE.
SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype IN ('c', 'u', 'p')
  AND connamespace = 'public'::regnamespace
ORDER BY 1, 2;

-- 4. Privilege tabel untuk anon dan authenticated.
-- anon memiliki privilege pada tabel operasional yang dibatasi RLS sesi PIN administrator
-- dari migration 005. Tanpa sesi PIN yang valid, anon tidak dapat membaca atau mengubah baris.
-- anon tidak boleh memiliki privilege pada admin_pin, admin_pin_sessions, dan public_request_limits.
-- Akses pengunjung publik melalui fungsi public_list_records, public_get_record,
-- public_reference_options, public_save_record, dan public_report_dataset.
-- authenticated: profiles = SELECT, UPDATE; activity_logs = SELECT, INSERT;
-- tabel operasional = SELECT, INSERT, UPDATE, DELETE. Tidak ada TRUNCATE.
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

-- 5. Policy RLS pada tabel aplikasi dan storage.
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename, policyname;

-- 6. Bucket Storage. Ketiga bucket harus memiliki public = false.
SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('signatures', 'reports', 'legacy-sources')
ORDER BY id;

-- 7. Profil administrator. Diharapkan tepat satu baris setelah akun dibuat.
SELECT count(*) AS administrator_profiles FROM public.profiles;

-- 8. Jumlah data per tabel untuk rekonsiliasi migrasi.
SELECT 'cadres' AS table_name, count(*) FROM public.cadres
UNION ALL SELECT 'tpk_teams', count(*) FROM public.tpk_teams
UNION ALL SELECT 'tpk_assistance_records', count(*) FROM public.tpk_assistance_records
UNION ALL SELECT 'acceptors', count(*) FROM public.acceptors
UNION ALL SELECT 'sub_family_records', count(*) FROM public.sub_family_records
UNION ALL SELECT 'sub_kb_records', count(*) FROM public.sub_kb_records
UNION ALL SELECT 'children', count(*) FROM public.children
UNION ALL SELECT 'child_growth_records', count(*) FROM public.child_growth_records
UNION ALL SELECT 'pregnancy_records', count(*) FROM public.pregnancy_records
UNION ALL SELECT 'pregnancy_checkups', count(*) FROM public.pregnancy_checkups
UNION ALL SELECT 'signature_settings', count(*) FROM public.signature_settings
UNION ALL SELECT 'report_archives', count(*) FROM public.report_archives
ORDER BY 1;

-- 9. Hak eksekusi fungsi akses publik.
-- Fungsi public_list_records, public_get_record, public_reference_options,
-- public_save_record, public_report_dataset, dan public_signature_visible
-- dapat dijalankan anon. Fungsi internal public_consume_limit, public_row_json,
-- public_check_payload, public_clean_payload, public_module_table,
-- public_module_columns, public_identity_label, dan public_reference_allowed
-- tidak dapat dijalankan anon maupun authenticated.
SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND routine_name LIKE 'public\_%'
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
ORDER BY routine_name, grantee;

-- 10. Fungsi login PIN. admin_pin_login, admin_pin_logout, admin_pin_session_info,
-- admin_pin_change, admin_pin_session_valid, dan is_administrator dapat dijalankan anon.
-- admin_pin_hash dan admin_request_token tidak dapat dijalankan anon maupun authenticated.
SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND (routine_name LIKE 'admin\_%' OR routine_name = 'is_administrator')
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
ORDER BY routine_name, grantee;

-- 11. Tidak ada fungsi publik untuk menghapus data.
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name ILIKE '%delete%';

