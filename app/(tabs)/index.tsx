import React, { useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Dimensions,
  RefreshControl,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Chip } from '../../src/design-system/Chip';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { space, radii, colors } from '../../src/design-system/tokens';
import {
  usePublishedTracks,
  usePopularArtists,
  toPlayerTrack,
  type TrackRow,
} from '../../src/features/catalog/useCatalog';
import { fmtDuration, fmtPlays } from '../../src/features/catalog/mockData';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { useAuth } from '../../src/hooks/useAuth';

const { width: SW } = Dimensions.get('window');
const CARD_W = SW - space[4] * 2;
const AnimPressable = Animated.createAnimatedComponent(Pressable);

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function PressScale({ children, onPress, style }: any) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimPressable
      style={[animStyle, style]}
      onPressIn={() => { scale.value = withTiming(0.97, { duration: 80 }); }}
      onPressOut={() => { scale.value = withTiming(1, { duration: 120 }); }}
      onPress={onPress}
    >
      {children}
    </AnimPressable>
  );
}

// ── Featured card (first real track) ──────────────────────────────────
function FeaturedCard({ track, onPlay }: { track: TrackRow; onPlay: () => void }) {
  const theme = useTheme();
  const coverUrl = track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url;
  return (
    <PressScale onPress={onPlay} style={styles.featuredCard}>
      {coverUrl ? (
        <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.accent }]} />
      )}
      <View style={styles.featuredOverlay}>
        <Text variant="label" color="rgba(251,246,236,0.65)" style={{ marginBottom: space[1] }}>
          FEATURED TRACK
        </Text>
        <Text variant="headline" color={colors.paper} numberOfLines={2} style={styles.featuredHeadline}>
          {track.title}
        </Text>
        <Text variant="captionMed" color="rgba(251,246,236,0.7)" style={{ marginBottom: space[3] }}>
          {track.artists?.stage_name ?? ''}
          {track.genre ? `  ·  ${track.genre}` : ''}
        </Text>
        <Pressable
          style={styles.featuredPlayBtn}
          onPress={onPlay}
          accessibilityRole="button"
          accessibilityLabel={`Play ${track.title}`}
        >
          <Text variant="bodyMed" color={theme.accent}>▶  Play now</Text>
        </Pressable>
      </View>
    </PressScale>
  );
}

// ── Brand card (empty catalog) ─────────────────────────────────────────
function BrandCard() {
  const theme = useTheme();
  return (
    <View style={[styles.featuredCard, { backgroundColor: theme.accent }]}>
      <View style={styles.brandOrb} />
      <View style={styles.featuredOverlay}>
        <Text variant="label" color="rgba(251,246,236,0.6)" style={{ marginBottom: space[2] }}>
          AUDIO LIBERIA
        </Text>
        <Text variant="headline" color={colors.paper} style={styles.featuredHeadline}>
          The Sound of{'\n'}West Africa
        </Text>
        <Text variant="captionMed" color="rgba(251,246,236,0.7)">
          Upload your first track via the Studio tab
        </Text>
      </View>
    </View>
  );
}

// ── Track row ─────────────────────────────────────────────────────────
function TrackRowItem({
  title, artistName, genre, durationSeconds, coverUrl, onPlay,
}: {
  title: string; artistName: string; genre: string | null;
  durationSeconds: number; coverUrl?: string | null;
  onPlay: () => void;
}) {
  const theme = useTheme();
  return (
    <PressScale onPress={onPlay} style={styles.trackRow}>
      <View style={[styles.trackCover, { backgroundColor: theme.surface }]}>
        {coverUrl
          ? <CoverArt uri={coverUrl} size={48} borderRadius={radii.md} />
          : <View style={[styles.trackCover, { backgroundColor: theme.border }]} />}
      </View>
      <View style={styles.trackInfo}>
        <Text variant="bodyMed" numberOfLines={1}>{title}</Text>
        <Text variant="caption" color={theme.textMuted} numberOfLines={1}>
          {artistName}{genre ? ` · ${genre}` : ''}
        </Text>
      </View>
      <Text variant="caption" color={theme.textMuted}>{fmtDuration(durationSeconds)}</Text>
    </PressScale>
  );
}

// ── Main screen ──────────────────────────────────────────────────────
export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const setQueue = usePlayerStore((s) => s.setQueue);
  const [activeFilter, setActiveFilter] = useState('All');
  const FILTERS = ['All', 'Hipco', 'Gbema', 'Afrobeats', 'Gospel', 'R&B'];
  const userInitial = (user?.email?.[0] ?? 'U').toUpperCase();

  const { data: liveTracks = [], isLoading, refetch, isRefetching } = usePublishedTracks(20);
  const { data: popularArtists = [] } = usePopularArtists(8);

  const hasLiveData = liveTracks.length > 0;
  const filteredTracks = activeFilter === 'All'
    ? liveTracks
    : liveTracks.filter((t) => t.genre?.toLowerCase() === activeFilter.toLowerCase());
  const displayTracks = filteredTracks;

  function playTrack(tracks: TrackRow[], idx: number) {
    const t = tracks[idx];
    if (!t) return;
    setQueue(tracks.map(toPlayerTrack), idx);
    if (t.audio_url) {
      audioService.load(t.audio_url).then(() => audioService.play());
    }
    router.push(`/player/${t.id}` as any);
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={theme.accent} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="headline">{greeting()}</Text>
            <Text variant="caption" color={theme.textMuted}>
              The sound of West Africa, in your pocket
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/settings' as any)}
            style={[styles.avatar, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Text variant="bodyMed" color={colors.white}>{userInitial}</Text>
          </Pressable>
        </View>

        {/* Genre filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
          <View style={styles.filterRow}>
            {FILTERS.map((f) => (
              <Chip key={f} label={f} selected={activeFilter === f} onPress={() => setActiveFilter(f)} />
            ))}
          </View>
        </ScrollView>

        {/* Featured */}
        <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}>FEATURED</Text>
        {isLoading ? (
          <View style={{ marginHorizontal: space[4] }}>
            <Skeleton width={CARD_W} height={220} borderRadius={radii.xl} />
          </View>
        ) : hasLiveData ? (
          <FeaturedCard track={liveTracks[0]} onPlay={() => playTrack(liveTracks, 0)} />
        ) : (
          <BrandCard />
        )}

        {/* New Releases */}
        {isLoading ? (
          <>
            <Text variant="subtitle" style={styles.sectionTitle}>New Releases</Text>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={styles.trackRow}>
                <Skeleton width={48} height={48} borderRadius={8} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton height={14} width="65%" />
                  <Skeleton height={11} width="40%" />
                </View>
                <Skeleton width={36} height={14} />
              </View>
            ))}
          </>
        ) : hasLiveData ? (
          <>
            <Text variant="subtitle" style={styles.sectionTitle}>
              {activeFilter === 'All' ? 'New Releases' : activeFilter}
            </Text>
            {displayTracks.length === 0 ? (
              <View style={styles.emptyState}>
                <Text variant="bodyMed" color={theme.textMuted} style={{ textAlign: 'center' }}>
                  No {activeFilter} tracks yet
                </Text>
                <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[2] }}>
                  Artists will upload {activeFilter} music here soon.
                </Text>
              </View>
            ) : (
              displayTracks.slice(0, 6).map((t, i) => (
                <TrackRowItem
                  key={t.id}
                  title={t.title}
                  artistName={t.artists?.stage_name ?? '—'}
                  genre={t.genre}
                  durationSeconds={t.duration_seconds}
                  coverUrl={t.cover_url ?? t.albums?.cover_url ?? t.artists?.cover_url}
                  onPlay={() => playTrack(displayTracks, i)}
                />
              ))
            )}
          </>
        ) : (
          <View style={styles.emptyState}>
            <Text variant="subtitle" color={theme.textMuted} style={{ textAlign: 'center' }}>
              No tracks yet
            </Text>
            <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[2] }}>
              Artists will upload music here. Check back soon, or upload your own via the Studio tab.
            </Text>
          </View>
        )}

        {/* Artists to Follow — real data only */}
        {popularArtists.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text variant="subtitle">Artists to Follow</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
              <View style={{ flexDirection: 'row', gap: space[3], paddingRight: space[4], paddingBottom: space[2] }}>
                {popularArtists.map((a) => (
                  <PressScale
                    key={a.id}
                    style={{ alignItems: 'center', gap: space[2], width: 90 }}
                    onPress={() => router.push(`/artist/${a.id}` as any)}
                  >
                    <View style={[styles.artistAvatar, { backgroundColor: theme.accent }]}>
                      {a.cover_url ? (
                        <CoverArt uri={a.cover_url} size={64} borderRadius={32} />
                      ) : (
                        <Text variant="label" color={colors.white} style={{ fontSize: 20 }}>
                          {a.stage_name[0]}
                        </Text>
                      )}
                    </View>
                    <Text variant="captionMed" numberOfLines={1} style={{ maxWidth: 86 }}>
                      {a.stage_name}
                    </Text>
                    <Text variant="label" color={theme.textMuted}>
                      {fmtPlays(a.monthly_listeners)}
                    </Text>
                  </PressScale>
                ))}
              </View>
            </ScrollView>
          </>
        )}

        {/* Made for You — real data only, needs 3+ tracks */}
        {hasLiveData && liveTracks.length > 2 && (
          <>
            <View style={styles.sectionHeader}>
              <Text variant="subtitle">Made for You</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: space[4] }}>
              <View style={{ flexDirection: 'row', gap: space[3], paddingRight: space[4], paddingBottom: space[2] }}>
                {liveTracks.slice(2, 7).map((t, i) => {
                  const coverUrl = t.cover_url ?? t.albums?.cover_url ?? t.artists?.cover_url;
                  return (
                    <PressScale key={t.id} onPress={() => playTrack(liveTracks, i + 2)}>
                      <View style={[styles.mfyCard, { backgroundColor: theme.surface }]}>
                        {coverUrl ? (
                          <Image source={{ uri: coverUrl }} style={{ width: 110, height: 110 }} resizeMode="cover" />
                        ) : (
                          <View style={[styles.mfyCard, { backgroundColor: theme.accent, opacity: 0.6 }]} />
                        )}
                      </View>
                      <Text variant="captionMed" numberOfLines={1} style={{ width: 110, marginTop: 6 }}>
                        {t.title}
                      </Text>
                      <Text variant="label" color={theme.textMuted} numberOfLines={1} style={{ width: 110 }}>
                        {t.artists?.stage_name ?? '—'}
                      </Text>
                    </PressScale>
                  );
                })}
              </View>
            </ScrollView>
          </>
        )}

        <View style={{ height: space[8] }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: space[8] },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2],
  },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  filterBar: { paddingLeft: space[4], marginVertical: space[3] },
  filterRow: { flexDirection: 'row', gap: space[2], paddingRight: space[4] },
  sectionLabel: { paddingHorizontal: space[4], marginBottom: space[2], marginTop: space[2] },
  sectionTitle: { paddingHorizontal: space[4], marginTop: space[5], marginBottom: space[3] },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space[4], marginTop: space[5], marginBottom: space[3],
  },
  // Featured
  featuredCard: { marginHorizontal: space[4], borderRadius: radii.xl, overflow: 'hidden', height: 220 },
  featuredOverlay: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: space[8],
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  featuredHeadline: { lineHeight: 28, marginBottom: space[1] },
  featuredPlayBtn: {
    alignSelf: 'flex-start', backgroundColor: colors.paper,
    paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radii.pill,
  },
  brandOrb: {
    position: 'absolute', bottom: -40, right: -40,
    width: 200, height: 200, borderRadius: 100,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  // Empty state
  emptyState: {
    marginHorizontal: space[4], marginTop: space[5],
    paddingVertical: space[6], paddingHorizontal: space[4],
    alignItems: 'center',
  },
  // Track row
  trackRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3] },
  trackCover: { width: 48, height: 48, borderRadius: radii.md, overflow: 'hidden' },
  trackInfo: { flex: 1 },
  // Artists
  artistAvatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Made for you
  mfyCard: { width: 110, height: 110, borderRadius: radii.lg, overflow: 'hidden' },
});
