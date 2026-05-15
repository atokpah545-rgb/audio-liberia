-- Migration 005: Enrich artists table + add lyrics to tracks
ALTER TABLE artists ADD COLUMN IF NOT EXISTS bio    text;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS genres text[] DEFAULT '{}';

ALTER TABLE tracks ADD COLUMN IF NOT EXISTS lyrics  text;
ALTER TABLE tracks ADD COLUMN IF NOT EXISTS cover_url text;
