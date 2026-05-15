-- Seed data for Audio Liberia (development only)
-- Run after 001_init.sql
-- NOTE: tracks require real audio_url values pointing to Supabase Storage.
-- Replace with actual signed URLs after uploading files.

-- Demo artist profile (requires a matching auth.users row — create via Supabase dashboard)
-- insert into profiles (id, handle, display_name, country, is_artist)
-- values ('00000000-0000-0000-0000-000000000001', '@demo_artist', 'Demo Artist', 'LR', true);

-- insert into artists (profile_id, stage_name, monthly_listeners)
-- values ('00000000-0000-0000-0000-000000000001', 'Kollie T', 12400);

-- Genres reference (informational — not a table, just documentation)
-- Hipco, Gbema, Afrobeats, Gospel, R&B, Reggae, Jazz, Traditional, Highlife
