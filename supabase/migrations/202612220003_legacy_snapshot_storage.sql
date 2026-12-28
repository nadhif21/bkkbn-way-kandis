-- Bucket privat untuk salinan sumber data lama dan hasil rekonsiliasi migrasi.
-- Migration ini dijalankan setelah 202612220002_private_storage.sql.
-- Objek tidak diberi policy pembaruan atau penghapusan agar salinan sumber tetap utuh.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'legacy-sources',
  'legacy-sources',
  false,
  20971520,
  ARRAY[
    'application/json',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY legacy_sources_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'legacy-sources' AND (SELECT public.is_administrator()));

CREATE POLICY legacy_sources_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'legacy-sources' AND (SELECT public.is_administrator()));

COMMIT;
