-- Migration 009: Auto-earnings on play + live monthly_listeners
-- Run in Supabase Dashboard → SQL Editor → New query
-- Safe to run multiple times (idempotent).

-- ── 1. Helper: recalculate monthly_listeners for one artist ───────────
CREATE OR REPLACE FUNCTION refresh_monthly_listeners(p_artist_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE artists
  SET monthly_listeners = (
    SELECT COUNT(DISTINCT p.profile_id)
    FROM plays p
    JOIN tracks t ON t.id = p.track_id
    WHERE t.artist_id = p_artist_id
      AND p.played_at >= NOW() - INTERVAL '30 days'
      AND p.profile_id IS NOT NULL
  )
  WHERE id = p_artist_id;
END;
$$;

-- ── 2. Trigger function: fires after each play row is inserted ─────────
CREATE OR REPLACE FUNCTION handle_new_play()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_artist_id uuid;
BEGIN
  -- Resolve the artist for this track
  SELECT artist_id INTO v_artist_id
  FROM tracks
  WHERE id = NEW.track_id;

  IF v_artist_id IS NOT NULL THEN
    -- Create L$0.10 earnings record for each stream
    INSERT INTO earnings (artist_id, track_id, amount_lrd, source, period_start, period_end, paid)
    VALUES (
      v_artist_id,
      NEW.track_id,
      0.10,
      'stream',
      CURRENT_DATE,
      CURRENT_DATE,
      false
    );

    -- Refresh the artist's monthly listener count
    PERFORM refresh_monthly_listeners(v_artist_id);
  END IF;

  RETURN NEW;
END;
$$;

-- ── 3. Attach the trigger to plays ────────────────────────────────────
DROP TRIGGER IF EXISTS on_play_inserted ON plays;
CREATE TRIGGER on_play_inserted
  AFTER INSERT ON plays
  FOR EACH ROW EXECUTE FUNCTION handle_new_play();

-- ── 4. Backfill monthly_listeners from existing play data ─────────────
DO $$
DECLARE
  v_artist_id uuid;
BEGIN
  FOR v_artist_id IN SELECT DISTINCT id FROM artists LOOP
    PERFORM refresh_monthly_listeners(v_artist_id);
  END LOOP;
END;
$$;

-- ── 5. Backfill earnings for plays that were inserted before this trigger
--        (Creates one L$0.10 row per existing play that has no earnings yet)
INSERT INTO earnings (artist_id, track_id, amount_lrd, source, period_start, period_end, paid)
SELECT
  t.artist_id,
  p.track_id,
  0.10,
  'stream',
  p.played_at::date,
  p.played_at::date,
  false
FROM plays p
JOIN tracks t ON t.id = p.track_id
WHERE t.artist_id IS NOT NULL
  -- Only backfill plays that don't already have an earnings record on that day
  AND NOT EXISTS (
    SELECT 1 FROM earnings e
    WHERE e.track_id = p.track_id
      AND e.period_start = p.played_at::date
      AND e.source = 'stream'
  );

-- ── Verify (uncomment to check) ───────────────────────────────────────
-- SELECT a.stage_name, a.monthly_listeners,
--        COUNT(p.id) AS total_plays,
--        SUM(e.amount_lrd) AS total_lrd
-- FROM artists a
-- LEFT JOIN tracks t ON t.artist_id = a.id
-- LEFT JOIN plays p ON p.track_id = t.id
-- LEFT JOIN earnings e ON e.artist_id = a.id
-- GROUP BY a.id, a.stage_name, a.monthly_listeners;
