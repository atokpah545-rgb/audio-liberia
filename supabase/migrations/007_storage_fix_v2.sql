-- Migration 007: Ensure storage buckets are public and accept all image types
-- MUST RUN in Supabase Dashboard → SQL Editor → New query
-- This is safe to run multiple times (idempotent).

-- ── Fix covers bucket ──────────────────────────────────────────────────
UPDATE storage.buckets
SET
  public            = true,
  file_size_limit   = 20971520,  -- 20 MB (phone photos can exceed 5 MB)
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

-- Insert the bucket if it somehow doesn't exist yet
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'covers', 'covers', true, 20971520,
  ARRAY['image/jpeg','image/jpg','image/png','image/webp','image/gif','image/heic','image/heif']
)
ON CONFLICT (id) DO NOTHING;

-- ── Fix audio bucket ───────────────────────────────────────────────────
UPDATE storage.buckets
SET
  public          = true,
  file_size_limit = 209715200  -- 200 MB
WHERE id = 'audio';

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('audio', 'audio', true, 209715200)
ON CONFLICT (id) DO NOTHING;

-- ── Recreate all storage policies (drop first so this is idempotent) ──
DO $$
BEGIN
  -- covers
  DROP POLICY IF EXISTS "covers_public_read"  ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_upload"  ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_update"  ON storage.objects;
  DROP POLICY IF EXISTS "covers_auth_delete"  ON storage.objects;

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

  -- audio
  DROP POLICY IF EXISTS "audio_public_read"   ON storage.objects;
  DROP POLICY IF EXISTS "audio_artist_upload" ON storage.objects;
  DROP POLICY IF EXISTS "audio_artist_delete" ON storage.objects;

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

-- ── Verify (optional — check the results) ─────────────────────────────
-- SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets;
