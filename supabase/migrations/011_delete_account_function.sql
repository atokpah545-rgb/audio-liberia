-- ─────────────────────────────────────────────────────────────────────────
-- delete_my_account()
--
-- Permanently deletes the calling user's account and ALL associated data.
-- Runs with SECURITY DEFINER so it can reach auth.users.
-- Grant is restricted to authenticated users only.
-- ─────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_artist_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Resolve artist id (may be null if account is listener-only)
  SELECT id INTO v_artist_id FROM artists WHERE profile_id = v_uid LIMIT 1;

  -- ── Listener data ───────────────────────────────────────────────────
  DELETE FROM likes    WHERE profile_id = v_uid;
  DELETE FROM follows  WHERE follower_id = v_uid;
  DELETE FROM plays    WHERE profile_id  = v_uid;

  -- ── Playlist data ───────────────────────────────────────────────────
  DELETE FROM playlist_tracks
    WHERE playlist_id IN (SELECT id FROM playlists WHERE owner_id = v_uid);
  DELETE FROM playlists WHERE owner_id = v_uid;

  -- ── Artist data (only if artist exists) ────────────────────────────
  IF v_artist_id IS NOT NULL THEN
    -- Plays on this artist's tracks logged by any listener
    DELETE FROM plays
      WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

    -- Royalty splits for artist's tracks
    DELETE FROM royalty_splits
      WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);

    -- Earnings & withdrawals
    DELETE FROM earnings    WHERE artist_id = v_artist_id;
    DELETE FROM withdrawals WHERE artist_id = v_artist_id;

    -- Tracks (removes from any playlists via FK cascade if set, else:)
    DELETE FROM playlist_tracks
      WHERE track_id IN (SELECT id FROM tracks WHERE artist_id = v_artist_id);
    DELETE FROM tracks WHERE artist_id = v_artist_id;

    -- Albums
    DELETE FROM albums  WHERE artist_id = v_artist_id;

    -- Artist row
    DELETE FROM artists WHERE id = v_artist_id;
  END IF;

  -- ── Profile ─────────────────────────────────────────────────────────
  DELETE FROM profiles WHERE id = v_uid;

  -- ── Auth user (this is the final step — session ends immediately) ───
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

-- Only authenticated users may call this
REVOKE ALL ON FUNCTION delete_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_my_account() TO authenticated;
