-- Migration 006: Fix storage bucket MIME types and ensure public access
-- Run this in Supabase SQL Editor → New query

-- Update covers bucket: add image/jpg and gif, ensure public=true
UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 10485760, -- raise to 10 MB
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif'
  ]
WHERE id = 'covers';

-- Update audio bucket: ensure public=true (so audio_url works without signed URL)
UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 209715200 -- 200 MB
WHERE id = 'audio';

-- Drop and recreate covers policies cleanly (idempotent)
DO $$
BEGIN
  DROP POLICY IF EXISTS "covers_public_read"   ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_upload"   ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_delete"   ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_update"   ON storage.objects;

  CREATE POLICY "covers_public_read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'covers');

  CREATE POLICY "covers_auth_upload"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'covers' AND auth.role() = 'authenticated');

  CREATE POLICY "covers_auth_update"
    ON storage.objects FOR UPDATE
    USING (bucket_id = 'covers' AND auth.role() = 'authenticated');

  CREATE POLICY "covers_auth_delete"
    ON storage.objects FOR DELETE
    USING (bucket_id = 'covers' AND auth.role() = 'authenticated');
END $$;

-- Drop and recreate audio policies cleanly
DO $$
BEGIN
  DROP POLICY IF EXISTS "audio_public_read"    ON storage.objects;
  DROP POLICY IF EXISTS "audio_artist_upload"  ON storage.objects;
  DROP POLICY IF EXISTS "audio_artist_delete"  ON storage.objects;

  CREATE POLICY "audio_public_read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'audio');

  CREATE POLICY "audio_artist_upload"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'audio' AND auth.role() = 'authenticated');

  CREATE POLICY "audio_artist_delete"
    ON storage.objects FOR DELETE
    USING (bucket_id = 'audio' AND auth.role() = 'authenticated');
END $$;
