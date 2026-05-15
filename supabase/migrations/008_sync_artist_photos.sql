-- Migration 008: Sync artist cover photos
-- Run in Supabase Dashboard → SQL Editor → New query
-- Safe to run multiple times (idempotent).

-- 1. If an artist has a cover_url but profiles.avatar_url is null, copy it over
UPDATE profiles p
SET avatar_url = a.cover_url
FROM artists a
WHERE a.profile_id = p.id
  AND a.cover_url IS NOT NULL
  AND (p.avatar_url IS NULL OR p.avatar_url = '');

-- 2. If an artist has no cover_url but profiles.avatar_url exists, copy it back
UPDATE artists a
SET cover_url = p.avatar_url
FROM profiles p
WHERE a.profile_id = p.id
  AND p.avatar_url IS NOT NULL
  AND p.avatar_url != ''
  AND (a.cover_url IS NULL OR a.cover_url = '');

-- 3. Also add avatar_url column to profiles if it somehow doesn't exist
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url text;

-- 4. Make sure profiles RLS allows artists to update their own avatar_url
DO $$
BEGIN
  DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
  CREATE POLICY "profiles_update_own"
    ON profiles FOR UPDATE
    USING (id = auth.uid());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Check results (optional - uncomment to verify):
-- SELECT a.id, a.stage_name, a.cover_url, p.avatar_url
-- FROM artists a JOIN profiles p ON p.id = a.profile_id;
