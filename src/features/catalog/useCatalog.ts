import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

// ─── Types returned from Supabase joins ──────────────────────────────
export interface TrackRow {
  id: string;
  title: string;
  cover_url: string | null;
  audio_url: string;
  waveform_peaks: number[] | null;
  duration_seconds: number;
  genre: string | null;
  explicit: boolean;
  allow_download: boolean;
  status: string;
  artists: { id: string; stage_name: string; cover_url: string | null } | null;
  albums:  { id: string; title: string;      cover_url: string | null } | null;
}

export interface ArtistRow {
  id: string;
  stage_name: string;
  cover_url: string | null;
  monthly_listeners: number;
  profile_id: string;
  profiles: { display_name: string; avatar_url: string | null; bio: string | null } | null;
}

export interface AlbumRow {
  id: string;
  title: string;
  cover_url: string | null;
  kind: string;
  released_at: string | null;
  artists: { id: string; stage_name: string } | null;
  tracks: TrackRow[];
}

// ─── Keys ─────────────────────────────────────────────────────────────
export const keys = {
  tracks:      (limit = 20)   => ['tracks', limit]       as const,
  newReleases: ()             => ['tracks', 'new']        as const,
  artist:      (id: string)   => ['artist', id]           as const,
  album:       (id: string)   => ['album', id]            as const,
  albumTracks: (id: string)   => ['album', id, 'tracks']  as const,
  artistTracks:(id: string)   => ['artist', id, 'tracks'] as const,
  likes:       (uid: string)  => ['likes', uid]           as const,
  follows:     (uid: string)  => ['follows', uid]         as const,
  playlists:   (uid: string)  => ['playlists', uid]       as const,
  search:      (q: string)    => ['search', q]            as const,
};

// ─── Tracks ───────────────────────────────────────────────────────────
export function usePublishedTracks(limit = 20) {
  return useQuery({
    queryKey: keys.tracks(limit),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tracks')
        .select('*, artists(id, stage_name, cover_url), albums(id, title, cover_url)')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as TrackRow[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useNewReleases(limit = 10) {
  return useQuery({
    queryKey: keys.newReleases(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tracks')
        .select('*, artists(id, stage_name, cover_url), albums(id, title, cover_url)')
        .eq('status', 'published')
        .order('released_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as TrackRow[];
    },
    staleTime: 5 * 60_000,
  });
}

// ─── Artists ──────────────────────────────────────────────────────────
export function usePopularArtists(limit = 8) {
  return useQuery({
    queryKey: ['artists', 'popular', limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('artists')
        .select('id, stage_name, cover_url, monthly_listeners')
        .order('monthly_listeners', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as Pick<ArtistRow, 'id' | 'stage_name' | 'cover_url' | 'monthly_listeners'>[];
    },
    staleTime: 10 * 60_000,
  });
}

export function useMyArtist(profileId: string | null) {
  return useQuery({
    queryKey: ['my-artist', profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('artists')
        .select('id, stage_name, cover_url')
        .eq('profile_id', profileId!)
        .single();
      if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows
      return data as Pick<ArtistRow, 'id' | 'stage_name' | 'cover_url'> | null;
    },
    enabled: !!profileId,
    staleTime: 10 * 60_000,
  });
}

export function useArtist(id: string) {
  return useQuery({
    queryKey: keys.artist(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('artists')
        .select('*, profiles(display_name, avatar_url, bio)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as ArtistRow;
    },
    enabled: !!id,
    staleTime: 10 * 60_000,
  });
}

export function useArtistTracks(artistId: string) {
  return useQuery({
    queryKey: keys.artistTracks(artistId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tracks')
        .select('*, artists(id, stage_name, cover_url), albums(id, title, cover_url)')
        .eq('artist_id', artistId)
        .eq('status', 'published')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TrackRow[];
    },
    enabled: !!artistId,
    staleTime: 5 * 60_000,
  });
}

// ─── Albums ───────────────────────────────────────────────────────────
export function useAlbum(id: string) {
  return useQuery({
    queryKey: keys.album(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('albums')
        .select(`
          *,
          artists(id, stage_name),
          tracks(*, artists(id, stage_name, cover_url), albums(id, title, cover_url))
        `)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as AlbumRow;
    },
    enabled: !!id,
    staleTime: 10 * 60_000,
  });
}

// ─── Likes ────────────────────────────────────────────────────────────
export function useLikes(userId: string | null) {
  return useQuery({
    queryKey: keys.likes(userId ?? ''),
    queryFn: async () => {
      if (!userId) return [] as string[];
      const { data, error } = await supabase
        .from('likes')
        .select('track_id')
        .eq('profile_id', userId);
      if (error) throw error;
      return ((data ?? []) as { track_id: string }[]).map((r) => r.track_id);
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
  });
}

export function useToggleLike(userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ trackId, liked }: { trackId: string; liked: boolean }) => {
      if (!userId) throw new Error('Not authenticated');
      if (liked) {
        await supabase.from('likes').delete().match({ profile_id: userId, track_id: trackId });
      } else {
        await supabase.from('likes').insert({ profile_id: userId, track_id: trackId } as any);
      }
    },
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: keys.likes(userId) });
    },
  });
}

// ─── Follows ─────────────────────────────────────────────────────────
export function useFollows(userId: string | null) {
  return useQuery({
    queryKey: keys.follows(userId ?? ''),
    queryFn: async () => {
      if (!userId) return [] as string[];
      const { data, error } = await supabase
        .from('follows')
        .select('artist_id')
        .eq('follower_id', userId);
      if (error) throw error;
      return ((data ?? []) as { artist_id: string }[]).map((r) => r.artist_id);
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
  });
}

// ─── Toggle Follow ────────────────────────────────────────────────────
export function useToggleFollow(userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ artistId, following }: { artistId: string; following: boolean }) => {
      if (!userId) throw new Error('Not authenticated');
      if (following) {
        await supabase.from('follows').delete().match({ follower_id: userId, artist_id: artistId } as any);
      } else {
        await supabase.from('follows').insert({ follower_id: userId, artist_id: artistId } as any);
      }
    },
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: keys.follows(userId) });
    },
  });
}

// ─── User playlists ───────────────────────────────────────────────────
export interface PlaylistRow {
  id: string;
  title: string;
  cover_url: string | null;
  is_public: boolean;
  created_at: string;
}

export function useUserPlaylists(userId: string | null) {
  return useQuery({
    queryKey: keys.playlists(userId ?? ''),
    queryFn: async () => {
      if (!userId) return [] as PlaylistRow[];
      const { data, error } = await supabase
        .from('playlists')
        .select('id, title, cover_url, is_public, created_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as PlaylistRow[];
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
  });
}

// ─── Delete playlist ──────────────────────────────────────────────────
export function useDeletePlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ playlistId, userId }: { playlistId: string; userId: string }) => {
      const { error } = await supabase
        .from('playlists')
        .delete()
        .eq('id', playlistId);
      if (error) throw error;
    },
    onSuccess: (_d, { userId }) => {
      qc.invalidateQueries({ queryKey: keys.playlists(userId) });
    },
  });
}

// ─── Create playlist ──────────────────────────────────────────────────
export function useCreatePlaylist(userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ title, isPublic }: { title: string; isPublic: boolean }) => {
      if (!userId) throw new Error('Not signed in');
      const { data, error } = await supabase
        .from('playlists')
        .insert({ owner_id: userId, title: title.trim(), is_public: isPublic })
        .select('id, title, cover_url, is_public, created_at')
        .single();
      if (error) throw error;
      return data as PlaylistRow;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.playlists(userId ?? '') });
    },
  });
}

// ─── Add track to playlist ────────────────────────────────────────────
export function useAddToPlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ playlistId, trackId }: { playlistId: string; trackId: string }) => {
      // playlist_tracks.position is NOT NULL — query current count for next position
      const { count, error: countError } = await supabase
        .from('playlist_tracks')
        .select('*', { count: 'exact', head: true })
        .eq('playlist_id', playlistId);
      if (countError) throw countError;

      const { error } = await supabase
        .from('playlist_tracks')
        .insert({ playlist_id: playlistId, track_id: trackId, position: count ?? 0 });
      if (error && error.code !== '23505') throw error; // ignore duplicate
    },
    onSuccess: (_d, { playlistId }) => {
      qc.invalidateQueries({ queryKey: ['playlist-tracks', playlistId] });
    },
  });
}

// ─── Playlist tracks ──────────────────────────────────────────────────
export function usePlaylistTracks(playlistId: string | null) {
  return useQuery({
    queryKey: ['playlist-tracks', playlistId],
    queryFn: async () => {
      if (!playlistId) return [] as TrackRow[];
      const { data, error } = await supabase
        .from('playlist_tracks')
        .select('position, tracks(*, artists(id, stage_name, cover_url), albums(id, title, cover_url))')
        .eq('playlist_id', playlistId)
        .order('position', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => r.tracks).filter(Boolean) as TrackRow[];
    },
    enabled: !!playlistId,
    staleTime: 2 * 60_000,
  });
}

// ─── Liked tracks (full rows) ─────────────────────────────────────────
export function useLikedTracks(userId: string | null) {
  return useQuery({
    queryKey: [...keys.likes(userId ?? ''), 'full'],
    queryFn: async () => {
      if (!userId) return [] as TrackRow[];
      const { data, error } = await supabase
        .from('likes')
        .select('track_id, tracks(*, artists(id, stage_name, cover_url), albums(id, title, cover_url))')
        .eq('profile_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as any[])
        .map((r) => r.tracks)
        .filter(Boolean) as TrackRow[];
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
  });
}

// ─── Followed artists (full rows) ─────────────────────────────────────
export function useFollowedArtists(userId: string | null) {
  return useQuery({
    queryKey: [...keys.follows(userId ?? ''), 'full'],
    queryFn: async () => {
      if (!userId) return [] as ArtistRow[];
      const { data, error } = await supabase
        .from('follows')
        .select('artist_id, artists(*, profiles(display_name, avatar_url, bio))')
        .eq('follower_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as any[])
        .map((r) => r.artists)
        .filter(Boolean) as ArtistRow[];
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
  });
}

// ─── Tracks by genre ─────────────────────────────────────────────────
export function useTracksByGenre(genre: string | null) {
  return useQuery({
    queryKey: ['tracks-genre', genre],
    queryFn: async () => {
      if (!genre) return [] as TrackRow[];
      const { data, error } = await supabase
        .from('tracks')
        .select('*, artists(id, stage_name, cover_url), albums(id, title, cover_url)')
        .eq('status', 'published')
        .ilike('genre', genre)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as TrackRow[];
    },
    enabled: !!genre,
    staleTime: 5 * 60_000,
  });
}

// ─── Full-text search ─────────────────────────────────────────────────
export interface SearchResults {
  tracks: TrackRow[];
  artists: ArtistRow[];
}

export function useSearch(query: string) {
  return useQuery({
    queryKey: keys.search(query),
    queryFn: async (): Promise<SearchResults> => {
      if (!query.trim()) return { tracks: [], artists: [] };
      const q = query.trim();
      const [tracksRes, artistsRes] = await Promise.all([
        supabase
          .from('tracks')
          .select('*, artists(id, stage_name, cover_url), albums(id, title, cover_url)')
          .eq('status', 'published')
          .ilike('title', `%${q}%`)
          .limit(15),
        supabase
          .from('artists')
          .select('*, profiles(display_name, avatar_url, bio)')
          .ilike('stage_name', `%${q}%`)
          .limit(8),
      ]);
      return {
        tracks: (tracksRes.data ?? []) as TrackRow[],
        artists: (artistsRes.data ?? []) as ArtistRow[],
      };
    },
    enabled: query.trim().length >= 2,
    staleTime: 30_000,
  });
}

// ─── Create artist ────────────────────────────────────────────────────
export function useCreateArtist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      profileId: string;
      stageName: string;
      bio?: string;
      coverUrl?: string | null;
      genres?: string[];
    }) => {
      const { data, error } = await supabase
        .from('artists')
        .insert({
          profile_id: payload.profileId,
          stage_name: payload.stageName.trim(),
          bio: payload.bio?.trim() || null,
          cover_url: payload.coverUrl || null,
          genres: payload.genres ?? [],
          monthly_listeners: 0,
        } as any)
        .select('id, stage_name, cover_url')
        .single();
      if (error) throw error;
      return data as Pick<ArtistRow, 'id' | 'stage_name' | 'cover_url'>;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['my-artist', variables.profileId] });
      qc.invalidateQueries({ queryKey: ['artists'] }); // refreshes Home & Discover artist lists
    },
  });
}

// ─── Update artist ────────────────────────────────────────────────────
export function useUpdateArtist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      artistId: string;
      profileId: string;
      stageName: string;
      bio?: string;
      coverUrl?: string | null;
      genres?: string[];
    }) => {
      const { error } = await supabase
        .from('artists')
        .update({
          stage_name: payload.stageName.trim(),
          bio: payload.bio?.trim() || null,
          ...(payload.coverUrl !== undefined ? { cover_url: payload.coverUrl } : {}),
          genres: payload.genres ?? [],
        } as any)
        .eq('id', payload.artistId);
      if (error) throw error;

      // Keep profiles.avatar_url in sync so it appears on Home/Search/Library too
      if (payload.coverUrl !== undefined && payload.coverUrl !== null) {
        await supabase
          .from('profiles')
          .update({ avatar_url: payload.coverUrl } as any)
          .eq('id', payload.profileId);
        // Ignore error — avatar sync is best-effort
      }
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['my-artist', variables.profileId] });
      qc.invalidateQueries({ queryKey: keys.artist(variables.artistId) });
      qc.invalidateQueries({ queryKey: ['artists'] }); // refreshes Home & Discover artist lists
    },
  });
}

// ─── My tracks (all statuses, for artist management) ─────────────────
export interface MyTrack {
  id: string;
  title: string;
  cover_url: string | null;
  genre: string | null;
  status: string;
  duration_seconds: number;
}

export function useMyTracks(artistId: string | null) {
  return useQuery({
    queryKey: ['my-tracks', artistId],
    queryFn: async () => {
      if (!artistId) return [] as MyTrack[];
      const { data, error } = await supabase
        .from('tracks')
        .select('id, title, cover_url, genre, status, duration_seconds')
        .eq('artist_id', artistId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as MyTrack[];
    },
    enabled: !!artistId,
    staleTime: 2 * 60_000,
  });
}

// ─── Update track ─────────────────────────────────────────────────────
export function useUpdateTrack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      trackId: string;
      artistId: string;
      title: string;
      genre: string | null;
      coverUrl?: string | null;
    }) => {
      const { error } = await supabase
        .from('tracks')
        .update({
          title: payload.title.trim(),
          genre: payload.genre || null,
          ...(payload.coverUrl !== undefined ? { cover_url: payload.coverUrl } : {}),
        } as any)
        .eq('id', payload.trackId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['my-tracks', variables.artistId] });
      qc.invalidateQueries({ queryKey: ['top-tracks', variables.artistId] });
      qc.invalidateQueries({ queryKey: ['artist-stats', variables.artistId] });
      qc.invalidateQueries({ queryKey: keys.tracks() });
      qc.invalidateQueries({ queryKey: keys.artistTracks(variables.artistId) });
    },
  });
}

// ─── Delete track ─────────────────────────────────────────────────────
export function useDeleteTrack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ trackId }: { trackId: string; artistId: string }) => {
      const { error } = await supabase
        .from('tracks')
        .delete()
        .eq('id', trackId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['my-tracks', variables.artistId] });
      qc.invalidateQueries({ queryKey: ['top-tracks', variables.artistId] });
      qc.invalidateQueries({ queryKey: ['artist-stats', variables.artistId] });
      qc.invalidateQueries({ queryKey: keys.tracks() });
      qc.invalidateQueries({ queryKey: keys.artistTracks(variables.artistId) });
    },
  });
}

// ─── Track lyrics ─────────────────────────────────────────────────────
export function useTrackLyrics(trackId: string | null) {
  return useQuery({
    queryKey: ['track-lyrics', trackId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tracks')
        .select('lyrics')
        .eq('id', trackId!)
        .single();
      if (error) throw error;
      return (data as any)?.lyrics as string | null;
    },
    enabled: !!trackId,
    staleTime: 60 * 60_000,
  });
}

// ─── Helper: map Supabase TrackRow → PlayerStore Track ───────────────
export function toPlayerTrack(t: TrackRow) {
  return {
    id: t.id,
    title: t.title,
    artistName: t.artists?.stage_name ?? 'Unknown',
    audioUrl: t.audio_url,
    coverUrl: t.cover_url ?? t.albums?.cover_url ?? t.artists?.cover_url ?? undefined,
    durationSeconds: t.duration_seconds,
    waveformPeaks: t.waveform_peaks ?? undefined,
    albumId: t.albums?.id,
    artistId: t.artists?.id,
  };
}
