-- Bucket privat untuk gambar tanda tangan dan arsip PDF laporan.
-- Migration ini dijalankan setelah 202612220001_initial_schema.sql.
-- Akses objek hanya diberikan kepada administrator yang tercatat di public.profiles.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'signatures',
    'signatures',
    false,
    2097152,
    ARRAY['image/png', 'image/jpeg']
  ),
  (
    'reports',
    'reports',
    false,
    20971520,
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
  )
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Tanda tangan: administrator dapat membaca dan mengelola objek.
CREATE POLICY signatures_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'signatures' AND (SELECT public.is_administrator()));

CREATE POLICY signatures_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'signatures' AND (SELECT public.is_administrator()));

CREATE POLICY signatures_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'signatures' AND (SELECT public.is_administrator()))
  WITH CHECK (bucket_id = 'signatures' AND (SELECT public.is_administrator()));

CREATE POLICY signatures_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'signatures' AND (SELECT public.is_administrator()));

-- Arsip laporan: administrator dapat membaca dan menambahkan objek.
-- Objek arsip tidak diberi policy pembaruan atau penghapusan agar dokumen
-- historis yang sudah disimpan tetap utuh.
CREATE POLICY reports_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'reports' AND (SELECT public.is_administrator()));

CREATE POLICY reports_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'reports' AND (SELECT public.is_administrator()));

COMMIT;
