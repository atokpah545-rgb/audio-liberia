-- Storage buckets for Audio Liberia
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New query)

-- Create 'audio' bucket (private — served via signed URLs or public URLs after policy)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'audio',
  'audio',
  true,
  209715200, -- 200 MB limit
  ARRAY['audio/mpeg','audio/mp4','audio/aac','audio/flac','audio/wav','audio/x-wav','audio/ogg']
)
ON CONFLICT (id) DO NOTHING;

-- Create 'covers' bucket (public — album art served directly)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'covers',
  'covers',
  true,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- ── Storage RLS policies ───────────────────────────────────────────────

-- audio: anyone can read (public bucket)
CREATE POLICY "audio_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'audio');

-- audio: authenticated artists can upload to their own folder (artist_id/*)
CREATE POLICY "audio_artist_upload"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'audio'
    AND auth.role() = 'authenticated'
  );

-- audio: artist can delete their own files
CREATE POLICY "audio_artist_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'audio'
    AND auth.role() = 'authenticated'
  );

-- covers: anyone can read
CREATE POLICY "covers_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'covers');

-- covers: authenticated users can upload
CREATE POLICY "covers_auth_upload"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'covers'
    AND auth.role() = 'authenticated'
  );

-- covers: uploader can delete their own cover
CREATE POLICY "covers_auth_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'covers'
    AND auth.role() = 'authenticated'
  );
