-- Migration 010: Safety fixes
-- Run in Supabase Dashboard → SQL Editor → New query
-- Safe to run multiple times (idempotent).

-- ── 1. Give playlist_tracks.position a default so inserts without it don't fail ──
--    The app now always computes and sends position, but this is a DB-level guard.
ALTER TABLE playlist_tracks ALTER COLUMN position SET DEFAULT 0;

-- ── 2. Add INSERT policy to earnings so the trigger (SECURITY DEFINER) works ──
--    The trigger handle_new_play() already uses SECURITY DEFINER which bypasses RLS,
--    but this policy ensures direct inserts from the service role also work cleanly.
DO $$
BEGIN
  DROP POLICY IF EXISTS "earnings_insert_trigger" ON earnings;
  CREATE POLICY "earnings_insert_trigger"
    ON earnings FOR INSERT
    WITH CHECK (
      exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
    );
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ── 3. Verify plays RLS allows artists to SELECT plays for their tracks ──
--    001_init.sql already created "plays_select" — this is a no-op re-create
--    that makes the migration idempotent if you run it after a DB reset.
DO $$
BEGIN
  DROP POLICY IF EXISTS "plays_select_artists" ON plays;
  CREATE POLICY "plays_select_artists"
    ON plays FOR SELECT
    USING (
      profile_id = auth.uid()
      OR exists (
        SELECT 1 FROM tracks t
        JOIN artists a ON a.id = t.artist_id
        WHERE t.id = track_id AND a.profile_id = auth.uid()
      )
    );
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
