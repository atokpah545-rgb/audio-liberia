-- Audio Liberia — initial schema
-- Run via: supabase db push  (or paste into Supabase SQL editor)

create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────────

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null,
  display_name text not null,
  avatar_url text,
  bio text,
  country text default 'LR',
  is_artist boolean default false,
  is_verified boolean default false,
  created_at timestamptz default now()
);

create table artists (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null references profiles(id) on delete cascade,
  stage_name text not null,
  cover_url text,
  monthly_listeners int default 0,
  created_at timestamptz default now()
);

create table albums (
  id uuid primary key default uuid_generate_v4(),
  artist_id uuid not null references artists(id) on delete cascade,
  title text not null,
  cover_url text,
  kind text check (kind in ('album','ep','single')) default 'album',
  released_at date,
  created_at timestamptz default now()
);

create table tracks (
  id uuid primary key default uuid_generate_v4(),
  album_id uuid references albums(id) on delete cascade,
  artist_id uuid not null references artists(id) on delete cascade,
  title text not null,
  audio_url text not null,
  waveform_peaks jsonb,
  duration_seconds int not null default 0,
  genre text,
  language text,
  explicit boolean default false,
  allow_download boolean default true,
  allow_remix boolean default false,
  status text check (status in ('draft','processing','published','removed')) default 'draft',
  released_at timestamptz,
  created_at timestamptz default now()
);

create table royalty_splits (
  track_id uuid not null references tracks(id) on delete cascade,
  payee_profile_id uuid references profiles(id),
  payee_name text not null,
  percent numeric(5,2) not null check (percent between 0 and 100),
  primary key (track_id, payee_profile_id, payee_name)
);

create table playlists (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  cover_url text,
  is_public boolean default true,
  created_at timestamptz default now()
);

create table playlist_tracks (
  playlist_id uuid not null references playlists(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  position int not null,
  added_at timestamptz default now(),
  primary key (playlist_id, track_id)
);

create table follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  artist_id uuid not null references artists(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, artist_id)
);

create table likes (
  profile_id uuid not null references profiles(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (profile_id, track_id)
);

create table plays (
  id bigserial primary key,
  profile_id uuid references profiles(id),
  track_id uuid references tracks(id),
  duration_ms int,
  country text,
  played_at timestamptz default now()
);
create index on plays (track_id, played_at);
create index on plays (profile_id, played_at);

create table earnings (
  id bigserial primary key,
  artist_id uuid references artists(id),
  track_id uuid references tracks(id),
  amount_lrd numeric(12,2) not null,
  source text default 'stream',
  period_start date,
  period_end date,
  paid boolean default false,
  created_at timestamptz default now()
);

create table withdrawals (
  id bigserial primary key,
  artist_id uuid references artists(id),
  amount_lrd numeric(12,2),
  method text check (method in ('mtn_momo','orange_money','bank')),
  destination text not null,
  status text check (status in ('pending','paid','failed')) default 'pending',
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────────
-- TRIGGER: auto-create profile on signup
-- Uses SECURITY DEFINER so it bypasses RLS on insert
-- ─────────────────────────────────────────────

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into profiles (id, handle, display_name, country)
  values (
    new.id,
    '@user_' || replace(gen_random_uuid()::text, '-', '')::text::varchar(8),
    coalesce(new.raw_user_meta_data->>'display_name', 'New Listener'),
    coalesce(new.raw_user_meta_data->>'country', 'LR')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ─────────────────────────────────────────────
-- ROW-LEVEL SECURITY
-- NOTE: edge functions use the service-role key and bypass RLS.
-- ─────────────────────────────────────────────

-- profiles ──────────────────────────────────
alter table profiles enable row level security;

create policy "profiles_select_all"
  on profiles for select using (true);

create policy "profiles_insert_own"
  on profiles for insert with check (auth.uid() = id);

create policy "profiles_update_own"
  on profiles for update using (auth.uid() = id);

create policy "profiles_delete_own"
  on profiles for delete using (auth.uid() = id);

-- artists ──────────────────────────────────
alter table artists enable row level security;

create policy "artists_select_all"
  on artists for select using (true);

create policy "artists_insert_own"
  on artists for insert with check (profile_id = auth.uid());

create policy "artists_update_own"
  on artists for update using (profile_id = auth.uid());

create policy "artists_delete_own"
  on artists for delete using (profile_id = auth.uid());

-- albums ──────────────────────────────────
alter table albums enable row level security;

create policy "albums_select_all"
  on albums for select using (true);

create policy "albums_insert_own"
  on albums for insert with check (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "albums_update_own"
  on albums for update using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "albums_delete_own"
  on albums for delete using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

-- tracks ──────────────────────────────────
alter table tracks enable row level security;

-- Listeners see published tracks; artists see their own drafts/processing too
create policy "tracks_select"
  on tracks for select using (
    status = 'published'
    or exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "tracks_insert_own"
  on tracks for insert with check (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "tracks_update_own"
  on tracks for update using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "tracks_delete_own"
  on tracks for delete using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

-- royalty_splits ───────────────────────────
alter table royalty_splits enable row level security;

create policy "royalty_splits_select"
  on royalty_splits for select using (
    payee_profile_id = auth.uid()
    or exists (
      select 1 from tracks t
      join artists a on a.id = t.artist_id
      where t.id = track_id and a.profile_id = auth.uid()
    )
  );

create policy "royalty_splits_insert_own"
  on royalty_splits for insert with check (
    exists (
      select 1 from tracks t
      join artists a on a.id = t.artist_id
      where t.id = track_id and a.profile_id = auth.uid()
    )
  );

create policy "royalty_splits_delete_own"
  on royalty_splits for delete using (
    exists (
      select 1 from tracks t
      join artists a on a.id = t.artist_id
      where t.id = track_id and a.profile_id = auth.uid()
    )
  );

-- playlists ────────────────────────────────
alter table playlists enable row level security;

create policy "playlists_select"
  on playlists for select using (is_public or owner_id = auth.uid());

create policy "playlists_insert_own"
  on playlists for insert with check (owner_id = auth.uid());

create policy "playlists_update_own"
  on playlists for update using (owner_id = auth.uid());

create policy "playlists_delete_own"
  on playlists for delete using (owner_id = auth.uid());

-- playlist_tracks ──────────────────────────
alter table playlist_tracks enable row level security;

create policy "playlist_tracks_select"
  on playlist_tracks for select using (
    exists (
      select 1 from playlists p
      where p.id = playlist_id and (p.is_public or p.owner_id = auth.uid())
    )
  );

create policy "playlist_tracks_insert_own"
  on playlist_tracks for insert with check (
    exists (
      select 1 from playlists p
      where p.id = playlist_id and p.owner_id = auth.uid()
    )
  );

create policy "playlist_tracks_delete_own"
  on playlist_tracks for delete using (
    exists (
      select 1 from playlists p
      where p.id = playlist_id and p.owner_id = auth.uid()
    )
  );

-- follows ──────────────────────────────────
alter table follows enable row level security;

create policy "follows_select_all"
  on follows for select using (true);

create policy "follows_insert_own"
  on follows for insert with check (follower_id = auth.uid());

create policy "follows_delete_own"
  on follows for delete using (follower_id = auth.uid());

-- likes ────────────────────────────────────
alter table likes enable row level security;

create policy "likes_select_all"
  on likes for select using (true);

create policy "likes_insert_own"
  on likes for insert with check (profile_id = auth.uid());

create policy "likes_delete_own"
  on likes for delete using (profile_id = auth.uid());

-- plays ────────────────────────────────────
-- Authenticated users insert their own plays.
-- Artists read plays for their own tracks (for analytics).
alter table plays enable row level security;

create policy "plays_insert_own"
  on plays for insert with check (profile_id = auth.uid());

create policy "plays_select"
  on plays for select using (
    profile_id = auth.uid()
    or exists (
      select 1 from tracks t
      join artists a on a.id = t.artist_id
      where t.id = track_id and a.profile_id = auth.uid()
    )
  );

-- earnings ─────────────────────────────────
-- Inserted by edge functions (service-role bypasses RLS).
alter table earnings enable row level security;

create policy "earnings_select_own"
  on earnings for select using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

-- withdrawals ──────────────────────────────
alter table withdrawals enable row level security;

create policy "withdrawals_select_own"
  on withdrawals for select using (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );

create policy "withdrawals_insert_own"
  on withdrawals for insert with check (
    exists (select 1 from artists where id = artist_id and profile_id = auth.uid())
  );
