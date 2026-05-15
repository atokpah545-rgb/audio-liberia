-- ─────────────────────────────────────────────────────────────────────────
-- delete_my_artist_profile()
--
-- Deletes ONLY the artist profile and all related content (tracks, albums,
-- plays, earnings, withdrawals, follows of this artist, royalty splits).
-- The caller's auth account and listener profile remain intact.
-- ─────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION delete_my_artist_profile()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_artist_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id INTO v_artist_id FROM artists WHERE profile_id = v_uid LIMIT 1;

  IF v_artist_id IS NULL THEN
    RAISE EXCEPTION 'No artist profile found for this account';
  END IF;

  -- Plays logged against this artist's tracks (by any listener)
  DELETE FROM plays
    WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

  -- Royalty splits attached to artist's tracks
  DELETE FROM royalty_splits
    WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

  -- Earnings & withdrawal records
  DELETE FROM earnings    WHERE artist_id = v_artist_id;
  DELETE FROM withdrawals WHERE artist_id = v_artist_id;

  -- Remove artist's tracks from any listener playlists
  DELETE FROM playlist_tracks
    WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

  -- Remove likes on artist's tracks
  DELETE FROM likes
    WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

  -- Tracks & albums
  DELETE FROM tracks WHERE artist_id = v_artist_id;
  DELETE FROM albums WHERE artist_id = v_artist_id;

  -- Listener follows of this artist
  DELETE FROM follows WHERE artist_id = v_artist_id;

  -- Artist row (last — everything above references it)
  DELETE FROM artists WHERE id = v_artist_id;
END;
$$;

REVOKE ALL ON FUNCTION delete_my_artist_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_my_artist_profile() TO authenticated;
