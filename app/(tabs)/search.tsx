import React, { useState, useCallback } from 'react';
import {
  View,
  TextInput,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { space, radii, colors } from '../../src/design-system/tokens';
import {
  useSearch,
  useTracksByGenre,
  toPlayerTrack,
  type TrackRow,
  type ArtistRow,
} from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { fmtDuration } from '../../src/features/catalog/mockData';

const GENRE_TILES: Array<{ label: string; color: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { label: 'Hipco',       color: '#C44C28', icon: 'mic-outline' },
  { label: 'Gbema',       color: '#2D5444', icon: 'musical-notes-outline' },
  { label: 'Afrobeats',   color: '#E8A020', icon: 'radio-outline' },
  { label: 'Gospel',      color: '#5B3A8A', icon: 'heart-outline' },
  { label: 'R&B',         color: '#D63D6E', icon: 'headset-outline' },
  { label: 'Reggae',      color: '#1A7A4A', icon: 'leaf-outline' },
  { label: 'Jazz',        color: '#2A4A7F', icon: 'cafe-outline' },
  { label: 'Traditional', color: '#8B4513', icon: 'globe-outline' },
  { label: 'Afropop',     color: '#B5520A', icon: 'sparkles-outline' },
  { label: 'Dancehall',   color: '#0A6B8A', icon: 'flame-outline' },
];

// ── Genre tile ─────────────────────────────────────────────────────────
function GenreTile({ item, onPress }: { item: typeof GENRE_TILES[0]; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.genreCard,
        { backgroundColor: item.color, opacity: pressed ? 0.85 : 1 },
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Browse ${item.label}`}
    >
      <Ionicons name={item.icon} size={28} color="rgba(255,255,255,0.35)" style={styles.genreIcon} />
      <Text variant="bodyMed" color={colors.white} style={{ fontFamily: 'Inter_700Bold' }}>
        {item.label}
      </Text>
    </Pressable>
  );
}

// ── Track result row ───────────────────────────────────────────────────
function TrackResult({ track, onPress }: { track: TrackRow; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.resultRow, { backgroundColor: pressed ? theme.surface : 'transparent' }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[styles.resultCover, { backgroundColor: theme.surface }]}>
        <CoverArt
          uri={track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url}
          size={48}
          borderRadius={radii.md}
        />
      </View>
      <View style={styles.resultInfo}>
        <Text variant="bodyMed" numberOfLines={1}>{track.title}</Text>
        <Text variant="caption" color={theme.textMuted} numberOfLines={1}>
          {track.artists?.stage_name ?? '—'}{track.genre ? ` · ${track.genre}` : ''}
        </Text>
      </View>
      <Text variant="caption" color={theme.textMuted}>{fmtDuration(track.duration_seconds)}</Text>
    </Pressable>
  );
}

// ── Artist result row ──────────────────────────────────────────────────
function ArtistResult({ artist, onPress }: { artist: ArtistRow; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.resultRow, { backgroundColor: pressed ? theme.surface : 'transparent' }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[styles.artistAvatar, { backgroundColor: theme.surface }]}>
        <CoverArt uri={artist.cover_url ?? artist.profiles?.avatar_url} size={48} borderRadius={24} />
      </View>
      <View style={styles.resultInfo}>
        <Text variant="bodyMed" numberOfLines={1}>{artist.stage_name}</Text>
        <Text variant="caption" color={theme.textMuted}>Artist</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

// ── Skeleton rows ──────────────────────────────────────────────────────
function ResultSkeleton() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <View key={i} style={[styles.resultRow, { gap: space[3] }]}>
          <Skeleton width={48} height={48} borderRadius={radii.md} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton height={13} width="60%" />
            <Skeleton height={10} width="40%" />
          </View>
          <Skeleton height={10} width={32} />
        </View>
      ))}
    </>
  );
}

// ── Genre browse view (shown when a tile is tapped) ────────────────────
function GenreBrowse({
  genre,
  onBack,
  onPlayTrack,
}: {
  genre: string;
  onBack: () => void;
  onPlayTrack: (tracks: TrackRow[], idx: number) => void;
}) {
  const theme = useTheme();
  const tile = GENRE_TILES.find((t) => t.label === genre);
  const { data: tracks = [], isLoading } = useTracksByGenre(genre);

  return (
    <>
      {/* Genre header */}
      <View style={[styles.genreHeader, { backgroundColor: tile?.color ?? theme.accent }]}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={colors.white} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text variant="label" color="rgba(255,255,255,0.65)" style={{ letterSpacing: 1.5 }}>GENRE</Text>
          <Text variant="headline" color={colors.white}>{genre}</Text>
        </View>
        {tile && <Ionicons name={tile.icon} size={40} color="rgba(255,255,255,0.2)" />}
      </View>

      {/* Track list */}
      {isLoading ? (
        <View style={{ paddingHorizontal: space[2], paddingTop: space[3] }}>
          <ResultSkeleton />
        </View>
      ) : tracks.length === 0 ? (
        <View style={styles.emptyGenre}>
          <Ionicons name="musical-notes-outline" size={52} color={theme.textMuted} />
          <Text variant="bodyMed" color={theme.textMuted} style={{ marginTop: space[3], textAlign: 'center' }}>
            No {genre} tracks yet
          </Text>
          <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[1], textAlign: 'center' }}>
            Artists will upload {genre} music here soon.
          </Text>
        </View>
      ) : (
        <View style={{ paddingHorizontal: space[2] }}>
          <Text variant="caption" color={theme.textMuted} style={{ paddingHorizontal: space[2], paddingVertical: space[3] }}>
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
          </Text>
          {tracks.map((t, i) => (
            <TrackResult
              key={t.id}
              track={t}
              onPress={() => onPlayTrack(tracks, i)}
            />
          ))}
        </View>
      )}
    </>
  );
}

// ── Main ───────────────────────────────────────────────────────────────
export default function SearchScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const setQueue = usePlayerStore((s) => s.setQueue);

  const { data: results, isLoading: searching } = useSearch(query);

  const playTrack = useCallback((tracks: TrackRow[], idx: number) => {
    const t = tracks[idx];
    if (!t) return;
    setQueue(tracks.map(toPlayerTrack), idx);
    if (t.audio_url) audioService.load(t.audio_url).then(() => audioService.play());
    router.push(`/player/${t.id}` as any);
  }, [setQueue, router]);

  const hasQuery = query.trim().length >= 2;
  const hasResults = results && (results.tracks.length > 0 || results.artists.length > 0);

  // When user types, close genre view
  function handleQueryChange(text: string) {
    setQuery(text);
    if (text.length > 0) setSelectedGenre(null);
  }

  function handleGenreTap(genre: string) {
    setSelectedGenre(genre);
    setQuery('');
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Search input */}
      <View style={styles.header}>
        <Text variant="headline" style={{ marginBottom: space[4] }}>Search</Text>
        <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} style={{ marginRight: 8 }} />
          <TextInput
            value={query}
            onChangeText={handleQueryChange}
            placeholder="Artists, songs, genres…"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, fontFamily: 'Inter_400Regular' }]}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search input"
          />
          {(query.length > 0 || selectedGenre) && (
            <Pressable
              onPress={() => { setQuery(''); setSelectedGenre(null); }}
              hitSlop={8}
              accessibilityLabel="Clear"
            >
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Genre browse view ── */}
        {selectedGenre && !hasQuery ? (
          <GenreBrowse
            genre={selectedGenre}
            onBack={() => setSelectedGenre(null)}
            onPlayTrack={playTrack}
          />
        ) : !hasQuery ? (
          /* ── Genre grid ── */
          <>
            <Text variant="subtitle" style={{ marginBottom: space[3] }}>Browse genres</Text>
            <View style={styles.grid}>
              {GENRE_TILES.map((tile) => (
                <GenreTile
                  key={tile.label}
                  item={tile}
                  onPress={() => handleGenreTap(tile.label)}
                />
              ))}
            </View>
          </>
        ) : searching ? (
          <ResultSkeleton />
        ) : !hasResults ? (
          <View style={styles.noResults}>
            <Ionicons name="search-outline" size={48} color={theme.textMuted} />
            <Text variant="bodyMed" color={theme.textMuted} style={{ marginTop: space[3] }}>
              No results for "{query}"
            </Text>
            <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[1] }}>
              Try a different spelling or artist name
            </Text>
          </View>
        ) : (
          /* ── Search results ── */
          <>
            {(results?.artists ?? []).length > 0 && (
              <>
                <Text variant="subtitle" style={styles.sectionLabel}>Artists</Text>
                {results!.artists.map((a) => (
                  <ArtistResult
                    key={a.id}
                    artist={a}
                    onPress={() => router.push(`/artist/${a.id}` as any)}
                  />
                ))}
              </>
            )}
            {(results?.tracks ?? []).length > 0 && (
              <>
                <Text variant="subtitle" style={styles.sectionLabel}>Songs</Text>
                {results!.tracks.map((t, i) => (
                  <TrackResult
                    key={t.id}
                    track={t}
                    onPress={() => playTrack(results!.tracks, i)}
                  />
                ))}
              </>
            )}
          </>
        )}

        <View style={{ height: space[8] }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: space[4], paddingTop: space[2] },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    marginBottom: space[4],
  },
  input: { flex: 1, fontSize: 15 },
  content: { paddingHorizontal: space[4], paddingBottom: space[8] },

  // Genre grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  genreCard: {
    width: '47%',
    height: 90,
    borderRadius: 16,
    padding: space[3],
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  genreIcon: {
    position: 'absolute',
    top: 10,
    right: 10,
  },

  // Genre header banner
  genreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.xl,
    padding: space[4],
    marginBottom: space[3],
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Empty state for genre
  emptyGenre: {
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: space[6],
  },

  // Result rows
  sectionLabel: { marginTop: space[4], marginBottom: space[2] },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    paddingHorizontal: space[2],
    borderRadius: radii.md,
  },
  resultCover: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  artistAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  resultInfo: { flex: 1 },
  noResults: {
    alignItems: 'center',
    paddingTop: 60,
  },
});
