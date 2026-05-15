import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  withSequence,
  Easing,
  FadeInDown,
  FadeInRight,
} from 'react-native-reanimated';

import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { space, radii, colors } from '../../src/design-system/tokens';
import {
  usePublishedTracks,
  usePopularArtists,
  toPlayerTrack,
  type TrackRow,
} from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { fmtDuration, fmtPlays } from '../../src/features/catalog/mockData';

const { width: SW } = Dimensions.get('window');

const GENRES = ['All', 'Hipco', 'Gbema', 'Afrobeats', 'Gospel', 'R&B', 'Reggae', 'Jazz', 'Traditional', 'Dancehall'];

const GENRE_COLORS: Record<string, [string, string]> = {
  All:         ['#C44C28', '#8E2F18'],
  Hipco:       ['#C44C28', '#6B1E0C'],
  Gbema:       ['#1A6B4A', '#0D3D29'],
  Afrobeats:   ['#E8A020', '#B8650A'],
  Gospel:      ['#5B3A8A', '#2E1555'],
  'R&B':       ['#C43068', '#7A0D35'],
  Reggae:      ['#1A7A4A', '#0A4228'],
  Jazz:        ['#2A4A8F', '#0F2255'],
  Traditional: ['#8B5513', '#4A2800'],
  Dancehall:   ['#9B1A4A', '#5A0820'],
};

const AnimPressable = Animated.createAnimatedComponent(Pressable);

// ── Animated press card ────────────────────────────────────────────────
function PressCard({ children, onPress, style }: any) {
  const scale = useSharedValue(1);
  const shadow = useSharedValue(12);
  const aStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    shadowRadius: shadow.value,
    shadowOpacity: 0.3,
    elevation: shadow.value,
  }));
  return (
    <AnimPressable
      style={[aStyle, style]}
      onPressIn={() => { scale.value = withSpring(0.95, { damping: 15 }); shadow.value = withTiming(4); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 15 }); shadow.value = withTiming(12); }}
      onPress={onPress}
    >
      {children}
    </AnimPressable>
  );
}

// ── Floating orb (ambient animation) ──────────────────────────────────
function FloatOrb({ size, color, top, left, delay = 0 }: { size: number; color: string; top: number; left: number; delay?: number }) {
  const ty = useSharedValue(0);
  useEffect(() => {
    ty.value = withRepeat(
      withSequence(
        withTiming(-14, { duration: 2800 + delay, easing: Easing.inOut(Easing.sin) }),
        withTiming(14,  { duration: 2800 + delay, easing: Easing.inOut(Easing.sin) })
      ), -1, true
    );
  }, []);
  const s = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, top, left, opacity: 0.15 }, s]}
    />
  );
}

// ── Hero banner card ───────────────────────────────────────────────────
function HeroBanner({ track, onPlay }: { track: TrackRow; onPlay: () => void }) {
  const theme = useTheme();
  const coverUrl = track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url;
  const [g1, g2] = GENRE_COLORS[track.genre ?? 'All'] ?? GENRE_COLORS['All'];

  return (
    <Animated.View entering={FadeInDown.duration(500)} style={styles.hero}>
      {coverUrl ? (
        <Image source={{ uri: coverUrl }} style={[StyleSheet.absoluteFill, { borderRadius: radii.xl }]} resizeMode="cover" blurRadius={2} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { borderRadius: radii.xl, backgroundColor: g1 }]}>
          <FloatOrb size={180} color={g2} top={-50} left={SW * 0.3} delay={0} />
          <FloatOrb size={100} color={g1}  top={80}  left={-20}      delay={800} />
        </View>
      )}
      {/* Gradient overlay */}
      <View style={[styles.heroOverlay, { borderRadius: radii.xl }]} />

      <View style={styles.heroContent}>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>FEATURED</Text>
        </View>
        <Text style={styles.heroTitle} numberOfLines={2}>{track.title}</Text>
        <Text style={styles.heroArtist} numberOfLines={1}>
          {track.artists?.stage_name ?? ''}
          {track.genre ? `  ·  ${track.genre}` : ''}
        </Text>
        <Pressable style={styles.heroPlayBtn} onPress={onPlay} accessibilityRole="button" accessibilityLabel={`Play ${track.title}`}>
          <Text style={styles.heroPlayText}>▶  Play Now</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

// ── Genre chip ─────────────────────────────────────────────────────────
function GenreChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const [c1] = GENRE_COLORS[label] ?? GENRE_COLORS['All'];
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.genreChip,
        selected
          ? { backgroundColor: c1, borderColor: c1 }
          : { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text
        style={[
          styles.genreChipText,
          { color: selected ? '#fff' : theme.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ── Big track card (horizontal scroll) ────────────────────────────────
function BigTrackCard({ track, index, onPlay }: { track: TrackRow; index: number; onPlay: () => void }) {
  const theme = useTheme();
  const coverUrl = track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url;
  const [c1] = GENRE_COLORS[track.genre ?? 'All'] ?? GENRE_COLORS['All'];
  const CARD_W = SW * 0.58;

  return (
    <Animated.View entering={FadeInRight.delay(index * 80).duration(400)}>
      <PressCard onPress={onPlay} style={[styles.bigCard, { width: CARD_W, backgroundColor: theme.surface, shadowColor: '#000' }]}>
        {/* Cover */}
        <View style={[styles.bigCardCover, { backgroundColor: c1 }]}>
          {coverUrl ? (
            <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ fontSize: 48 }}>🎵</Text>
            </View>
          )}
          {/* Gloss */}
          <View style={styles.bigCardGloss} />
          {/* Genre badge */}
          {track.genre && (
            <View style={[styles.genrePill, { backgroundColor: c1 }]}>
              <Text style={styles.genrePillText}>{track.genre}</Text>
            </View>
          )}
        </View>

        <View style={styles.bigCardInfo}>
          <Text style={[styles.bigCardTitle, { color: theme.text }]} numberOfLines={1}>{track.title}</Text>
          <Text style={[styles.bigCardArtist, { color: theme.textMuted }]} numberOfLines={1}>
            {track.artists?.stage_name ?? '—'}
          </Text>
          <View style={styles.bigCardMeta}>
            <Text style={[styles.bigCardDuration, { color: theme.textMuted }]}>
              {fmtDuration(track.duration_seconds)}
            </Text>
          </View>
        </View>
      </PressCard>
    </Animated.View>
  );
}

// ── Artist bubble ──────────────────────────────────────────────────────
function ArtistBubble({ artist, index, onPress }: { artist: any; index: number; onPress: () => void }) {
  const theme = useTheme();
  const [c1] = GENRE_COLORS['All'];
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(350)} style={styles.artistBubble}>
      <PressCard onPress={onPress} style={{ alignItems: 'center' }}>
        <View style={[styles.artistRing, { borderColor: c1 }]}>
          <View style={[styles.artistAvatarWrap, { backgroundColor: theme.surface }]}>
            {artist.cover_url ? (
              <Image source={{ uri: artist.cover_url }} style={styles.artistAvatar} resizeMode="cover" />
            ) : (
              <View style={[styles.artistAvatarWrap, { backgroundColor: c1, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ fontSize: 22, color: '#fff' }}>{artist.stage_name[0]}</Text>
              </View>
            )}
          </View>
        </View>
        <Text style={[styles.artistName, { color: theme.text }]} numberOfLines={1}>{artist.stage_name}</Text>
        <Text style={[styles.artistListeners, { color: theme.textMuted }]}>{fmtPlays(artist.monthly_listeners)}</Text>
      </PressCard>
    </Animated.View>
  );
}

// ── Track list row ─────────────────────────────────────────────────────
function TrackListRow({ track, index, onPlay }: { track: TrackRow; index: number; onPlay: () => void }) {
  const theme = useTheme();
  const coverUrl = track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url;
  const [c1] = GENRE_COLORS[track.genre ?? 'All'] ?? GENRE_COLORS['All'];
  return (
    <Animated.View entering={FadeInDown.delay(index * 40).duration(300)}>
      <PressCard onPress={onPlay} style={[styles.listRow, { backgroundColor: theme.surface, shadowColor: '#000' }]}>
        <View style={[styles.listCover, { backgroundColor: c1 }]}>
          {coverUrl ? (
            <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <Text style={{ fontSize: 20, alignSelf: 'center', marginTop: 10 }}>🎵</Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.listTitle, { color: theme.text }]} numberOfLines={1}>{track.title}</Text>
          <Text style={[styles.listArtist, { color: theme.textMuted }]} numberOfLines={1}>
            {track.artists?.stage_name ?? '—'}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {track.genre && (
            <View style={[styles.miniGenrePill, { backgroundColor: c1 + '33' }]}>
              <Text style={[styles.miniGenreText, { color: c1 }]}>{track.genre}</Text>
            </View>
          )}
          <Text style={[styles.listDuration, { color: theme.textMuted }]}>{fmtDuration(track.duration_seconds)}</Text>
        </View>
      </PressCard>
    </Animated.View>
  );
}

// ── Section header ─────────────────────────────────────────────────────
function SectionHeader({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      {onSeeAll && (
        <Pressable onPress={onSeeAll} hitSlop={8}>
          <Text style={[styles.seeAll, { color: theme.accent }]}>See all</Text>
        </Pressable>
      )}
    </View>
  );
}

// ── Main ───────────────────────────────────────────────────────────────
export default function DiscoverScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [selectedGenre, setSelectedGenre] = useState('All');
  const setQueue = usePlayerStore((s) => s.setQueue);

  const { data: allTracks = [], isLoading, refetch, isRefetching } = usePublishedTracks(50);
  const { data: popularArtists = [], isLoading: loadingArtists } = usePopularArtists(10);

  const filtered = selectedGenre === 'All'
    ? allTracks
    : allTracks.filter((t) => t.genre === selectedGenre);

  const featured = filtered[0] ?? allTracks[0] ?? null;
  const trending  = (filtered.length > 0 ? filtered : allTracks).slice(0, 10);
  const listItems = (filtered.length > 0 ? filtered : allTracks).slice(10);

  const play = useCallback((tracks: TrackRow[], idx: number) => {
    if (!tracks[idx]) return;
    setQueue(tracks.map(toPlayerTrack), idx);
    const t = tracks[idx];
    if (t.audio_url) audioService.load(t.audio_url).then(() => audioService.play());
    router.push(`/player/${t.id}` as any);
  }, [setQueue, router]);

  const isEmpty = !isLoading && allTracks.length === 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Ambient background orbs */}
      <FloatOrb size={240} color={colors.terra} top={-60}  left={SW * 0.4} delay={0}    />
      <FloatOrb size={120} color={colors.gold}  top={300} left={-30}        delay={1200} />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Discover</Text>
          <Text style={[styles.headerSub, { color: theme.textMuted }]}>Find your next favourite song</Text>
        </View>
        <Pressable
          style={[styles.searchBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => router.push('/(tabs)/search' as any)}
          accessibilityRole="button"
          accessibilityLabel="Go to search"
        >
          <Text style={{ fontSize: 18 }}>🔍</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={theme.accent} />
        }
      >
        {/* Genre chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space[5] }}>
          <View style={styles.chips}>
            {GENRES.map((g) => (
              <GenreChip
                key={g}
                label={g}
                selected={selectedGenre === g}
                onPress={() => setSelectedGenre(g)}
              />
            ))}
          </View>
        </ScrollView>

        {/* Hero / Featured */}
        {isLoading ? (
          <Skeleton width={SW - space[4] * 2} height={240} borderRadius={radii.xl} style={{ marginHorizontal: space[4] }} />
        ) : featured ? (
          <HeroBanner track={featured} onPlay={() => play(allTracks, allTracks.indexOf(featured))} />
        ) : null}

        {/* Trending horizontal scroll */}
        {(isLoading || trending.length > 0) && (
          <View style={{ marginTop: space[6] }}>
            <SectionHeader
              title={selectedGenre === 'All' ? 'Trending Now' : `Trending in ${selectedGenre}`}
            />
            {isLoading ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
                <View style={{ flexDirection: 'row', gap: space[3], paddingRight: space[4] }}>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} width={SW * 0.58} height={220} borderRadius={radii.xl} />
                  ))}
                </View>
              </ScrollView>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
                <View style={{ flexDirection: 'row', gap: space[3], paddingRight: space[4] }}>
                  {trending.map((t, i) => (
                    <BigTrackCard
                      key={t.id}
                      track={t}
                      index={i}
                      onPlay={() => play(trending, i)}
                    />
                  ))}
                </View>
              </ScrollView>
            )}
          </View>
        )}

        {/* Popular artists */}
        {(loadingArtists || popularArtists.length > 0) && (
          <View style={{ marginTop: space[6] }}>
            <SectionHeader title="Popular Artists" onSeeAll={() => router.push('/(tabs)/search' as any)} />
            {loadingArtists ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
                <View style={{ flexDirection: 'row', gap: space[4] }}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <View key={i} style={{ alignItems: 'center', gap: space[2] }}>
                      <Skeleton width={72} height={72} borderRadius={36} />
                      <Skeleton width={60} height={11} />
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
                <View style={{ flexDirection: 'row', gap: space[4], paddingRight: space[4] }}>
                  {popularArtists.map((a, i) => (
                    <ArtistBubble
                      key={a.id}
                      artist={a}
                      index={i}
                      onPress={() => router.push(`/artist/${a.id}` as any)}
                    />
                  ))}
                </View>
              </ScrollView>
            )}
          </View>
        )}

        {/* Track list */}
        {(isLoading || listItems.length > 0) && (
          <View style={{ marginTop: space[6] }}>
            <SectionHeader title="More to Explore" />
            <View style={{ paddingHorizontal: space[4], gap: space[2] }}>
              {isLoading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <View key={i} style={{ flexDirection: 'row', gap: space[3], alignItems: 'center', marginBottom: space[1] }}>
                      <Skeleton width={52} height={52} borderRadius={radii.lg} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Skeleton height={13} width="60%" />
                        <Skeleton height={10} width="38%" />
                      </View>
                    </View>
                  ))
                : listItems.map((t, i) => (
                    <TrackListRow
                      key={t.id}
                      track={t}
                      index={i}
                      onPlay={() => play(listItems, i)}
                    />
                  ))}
            </View>
          </View>
        )}

        {/* Empty state */}
        {isEmpty && (
          <View style={styles.emptyState}>
            <Text style={{ fontSize: 56, marginBottom: space[4] }}>🎵</Text>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No tracks yet</Text>
            <Text style={[styles.emptySub, { color: theme.textMuted }]}>
              Be the first to upload music on Audio Liberia. Go to the Studio tab to get started.
            </Text>
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: space[8] },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[5],
    paddingTop: space[2],
    paddingBottom: space[4],
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: 'BricolageGrotesque_700Bold',
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Genre chips
  chips: { flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingRight: space[6] },
  genreChip: {
    paddingHorizontal: space[4],
    paddingVertical: space[2] + 1,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  genreChipText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },

  // Hero banner
  hero: {
    marginHorizontal: space[4],
    height: 240,
    borderRadius: radii.xl,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  heroContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: space[5],
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.gold,
    paddingHorizontal: space[3],
    paddingVertical: 3,
    borderRadius: radii.pill,
    marginBottom: space[2],
  },
  heroBadgeText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: colors.ink,
    letterSpacing: 1.5,
  },
  heroTitle: {
    fontSize: 26,
    fontFamily: 'BricolageGrotesque_700Bold',
    color: '#fff',
    lineHeight: 32,
    marginBottom: 4,
  },
  heroArtist: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: space[3],
  },
  heroPlayBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.gold,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.pill,
  },
  heroPlayText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: colors.ink,
  },

  // Section header
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    marginBottom: space[3],
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'BricolageGrotesque_700Bold',
    letterSpacing: -0.3,
  },
  seeAll: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },

  // Big track card
  bigCard: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
  },
  bigCardCover: {
    width: '100%',
    aspectRatio: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  bigCardGloss: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: '40%',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  genrePill: {
    position: 'absolute',
    bottom: space[2],
    left: space[2],
    paddingHorizontal: space[2],
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  genrePillText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    letterSpacing: 0.8,
  },
  bigCardInfo: {
    padding: space[3],
  },
  bigCardTitle: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    marginBottom: 2,
  },
  bigCardArtist: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
  },
  bigCardMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  bigCardDuration: { fontSize: 10, fontFamily: 'Inter_400Regular' },

  // Artist bubbles
  artistBubble: { alignItems: 'center', gap: space[2], width: 82 },
  artistRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistAvatarWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    overflow: 'hidden',
  },
  artistAvatar: { width: '100%', height: '100%' },
  artistName: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    textAlign: 'center',
    maxWidth: 80,
  },
  artistListeners: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
  },

  // List rows
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.lg,
    padding: space[3],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    elevation: 2,
  },
  listCover: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  listTitle: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    marginBottom: 2,
  },
  listArtist: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
  },
  listDuration: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  miniGenrePill: {
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  miniGenreText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.5,
  },

  // Empty state
  emptyState: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: space[8],
  },
  emptyTitle: {
    fontSize: 22,
    fontFamily: 'BricolageGrotesque_700Bold',
    marginBottom: space[2],
  },
  emptySub: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
  },
});
