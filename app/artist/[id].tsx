import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Dimensions,
  Image,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  interpolate,
  Extrapolation,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { CoverArt } from '../../src/components/CoverArt';
import { Skeleton } from '../../src/components/Skeleton';
import {
  useArtist,
  useArtistTracks,
  useFollows,
  useToggleFollow,
  toPlayerTrack,
} from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { space, radii, colors } from '../../src/design-system/tokens';
import { useAuth } from '../../src/hooks/useAuth';

const { width: SW } = Dimensions.get('window');
const HERO_H      = SW * 0.95;
const DISC_SIZE   = Math.min(SW * 0.68, 260);
const DISC_INNER  = DISC_SIZE * 0.54;

function fmtListeners(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const theme   = useTheme();
  const { user } = useAuth();

  const { data: artist, isLoading: loadingArtist, refetch } = useArtist(id ?? '');
  const { data: tracks = [], isLoading: loadingTracks } = useArtistTracks(id ?? '');
  const { data: followedIds = [] } = useFollows(user?.id ?? null);
  const toggleFollow = useToggleFollow(user?.id ?? null);
  const setQueue = usePlayerStore((s) => s.setQueue);

  const isLoading = loadingArtist || loadingTracks;
  const following = id ? followedIds.includes(id) : false;
  const coverUri  = artist?.cover_url ?? artist?.profiles?.avatar_url ?? null;

  // ── Spinning disc animation ──────────────────────────────────────────
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(
      withTiming(360, { duration: 12000, easing: Easing.linear }),
      -1,
      false
    );
  }, []);

  // ── Scroll-driven effects ────────────────────────────────────────────
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const discStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${spin.value}deg` },
      {
        translateY: interpolate(
          scrollY.value,
          [0, HERO_H],
          [0, -HERO_H * 0.2],
          Extrapolation.CLAMP
        ),
      },
      {
        scale: interpolate(
          scrollY.value,
          [0, HERO_H * 0.6],
          [1, 0.6],
          Extrapolation.CLAMP
        ),
      },
    ],
    opacity: interpolate(scrollY.value, [0, HERO_H * 0.5], [1, 0], Extrapolation.CLAMP),
  }));

  const headerOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [HERO_H * 0.55, HERO_H * 0.75],
      [0, 1],
      Extrapolation.CLAMP
    ),
  }));

  function playAll(startIndex = 0) {
    if (!tracks.length) return;
    setQueue(tracks.map(toPlayerTrack), startIndex);
    if (tracks[startIndex]?.audio_url) {
      audioService.load(tracks[startIndex].audio_url).then(() => audioService.play());
    }
  }

  // Pick a fallback image: first track cover if artist has none
  // Try every possible image source in priority order
  const fallbackUri = tracks.reduce<string | null>(
    (found, t) => found ?? t.cover_url ?? t.albums?.cover_url ?? t.artists?.cover_url ?? null,
    null
  );
  const displayUri = coverUri ?? fallbackUri;

  return (
    <View style={styles.root}>

      {/* ── Sticky header ── */}
      <Animated.View
        style={[
          styles.stickyHeader,
          { backgroundColor: '#0B0806', paddingTop: insets.top + 4 },
          headerOpacity,
        ]}
        pointerEvents="none"
      >
        <Text variant="subtitle" style={{ color: colors.paper }} numberOfLines={1}>
          {artist?.stage_name ?? ''}
        </Text>
      </Animated.View>

      {/* ── Back button ── */}
      <Pressable
        onPress={() => router.back()}
        style={[styles.backBtn, { top: insets.top + 8 }]}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <View style={styles.backPill}>
          <Ionicons name="chevron-back" size={18} color={colors.paper} />
          <Text style={styles.backText}>Back</Text>
        </View>
      </Pressable>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={colors.gold} />
        }
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          {/* Blurred background layer */}
          {displayUri ? (
            <Image
              source={{ uri: displayUri }}
              style={StyleSheet.absoluteFillObject}
              blurRadius={28}
              resizeMode="cover"
            />
          ) : (
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#150900' }]} />
          )}

          {/* Dark overlay for contrast */}
          <View style={[StyleSheet.absoluteFillObject, styles.heroOverlay]} />

          {/* Ambient glow behind disc */}
          <View style={styles.discGlow} />

          {/* ── Spinning disc ── */}
          {isLoading ? (
            <Skeleton
              width={DISC_SIZE}
              height={DISC_SIZE}
              borderRadius={DISC_SIZE / 2}
              style={{ marginBottom: 80 }}
            />
          ) : (
            <Animated.View style={[styles.disc, discStyle]}>
              {/* Groove rings — create the vinyl record look */}
              <View style={styles.groove1} />
              <View style={styles.groove2} />
              <View style={styles.groove3} />
              <View style={styles.groove4} />

              {/* Artist photo in the center label area */}
              <View style={styles.discInner}>
                {displayUri ? (
                  <Image
                    source={{ uri: displayUri }}
                    style={styles.discImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.discPlaceholder}>
                    <Ionicons
                      name="person"
                      size={DISC_INNER * 0.38}
                      color="rgba(212,162,89,0.5)"
                    />
                  </View>
                )}
              </View>

              {/* Center dot (like a vinyl spindle hole) */}
              <View style={styles.centerDot} />
            </Animated.View>
          )}

          {/* ── Artist name + listeners at bottom of hero ── */}
          <View style={styles.heroInfo}>
            {isLoading ? (
              <>
                <Skeleton height={34} width={180} borderRadius={6} style={{ marginBottom: 8 }} />
                <Skeleton height={13} width={130} borderRadius={4} />
              </>
            ) : (
              <>
                <Text style={styles.heroName}>{artist?.stage_name ?? '—'}</Text>
                <Text style={styles.heroListeners}>
                  {fmtListeners(artist?.monthly_listeners ?? 0)} monthly listeners
                </Text>
              </>
            )}
          </View>
        </View>

        {/* ── Actions ── */}
        <View style={[styles.actions, { backgroundColor: theme.bg }]}>
          <Pressable
            onPress={() => playAll(0)}
            style={[styles.playBtn, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Play all"
          >
            <Ionicons name="play" size={18} color={colors.white} style={{ marginLeft: 3 }} />
            <Text style={[styles.btnLabel, { color: colors.white }]}>Play</Text>
          </Pressable>

          <Pressable
            onPress={() => id && toggleFollow.mutate({ artistId: id, following })}
            style={[
              styles.followBtn,
              {
                backgroundColor: following ? theme.accent + '22' : 'transparent',
                borderColor: following ? theme.accent : theme.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={following ? 'Unfollow' : 'Follow'}
          >
            {following && (
              <Ionicons name="checkmark" size={16} color={theme.accent} style={{ marginRight: 4 }} />
            )}
            <Text style={[styles.btnLabel, { color: following ? theme.accent : theme.text }]}>
              {following ? 'Following' : 'Follow'}
            </Text>
          </Pressable>
        </View>

        {/* ── Bio ── */}
        {artist?.profiles?.bio ? (
          <View style={[styles.bioCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text variant="caption" color={theme.textMuted} style={{ lineHeight: 20 }}>
              {artist.profiles.bio}
            </Text>
          </View>
        ) : null}

        {/* ── Popular tracks ── */}
        <Text variant="subtitle" style={[styles.sectionTitle, { color: theme.text }]}>Popular</Text>

        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <View key={i} style={styles.trackRow}>
                <Text style={[styles.trackNum, { color: theme.textMuted }]}>{i + 1}</Text>
                <Skeleton width={48} height={48} borderRadius={radii.md} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton height={14} width="65%" />
                  <Skeleton height={11} width="40%" />
                </View>
                <Skeleton width={36} height={14} />
              </View>
            ))
          : tracks.slice(0, 10).map((t, i) => (
              <Pressable
                key={t.id}
                style={({ pressed }) => [
                  styles.trackRow,
                  { backgroundColor: pressed ? theme.surface : 'transparent' },
                ]}
                onPress={() => playAll(i)}
                accessibilityRole="button"
                accessibilityLabel={`Play ${t.title}`}
              >
                <Text style={[styles.trackNum, { color: theme.textMuted }]}>{i + 1}</Text>
                <CoverArt
                  uri={t.cover_url ?? t.albums?.cover_url ?? t.artists?.cover_url}
                  size={48}
                  borderRadius={radii.md}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMed" numberOfLines={1}>{t.title}</Text>
                  <Text variant="caption" color={theme.textMuted} numberOfLines={1}>
                    {t.albums?.title ?? t.genre ?? '—'}
                  </Text>
                </View>
                <Text variant="caption" color={theme.textMuted}>
                  {fmtDuration(t.duration_seconds)}
                </Text>
              </Pressable>
            ))}

        <View style={{ height: 120 }} />
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0806' },

  // Sticky header
  stickyHeader: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    zIndex: 10,
    alignItems: 'center',
    paddingBottom: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },

  // Back button
  backBtn: {
    position: 'absolute',
    left: space[4],
    zIndex: 20,
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: radii.pill,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  backText: {
    fontSize: 14,
    color: colors.paper,
    fontFamily: 'Inter_500Medium',
  },

  // Hero
  hero: {
    width: SW,
    height: HERO_H,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroOverlay: {
    backgroundColor: 'rgba(8,4,1,0.78)',
  },

  // Ambient glow — soft halo behind the disc
  discGlow: {
    position: 'absolute',
    width: DISC_SIZE * 1.5,
    height: DISC_SIZE * 1.5,
    borderRadius: (DISC_SIZE * 1.5) / 2,
    backgroundColor: 'rgba(212,162,89,0.06)',
    shadowColor: colors.gold,
    shadowOpacity: 0.5,
    shadowRadius: 50,
    shadowOffset: { width: 0, height: 0 },
  },

  // Spinning disc
  disc: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    borderRadius: DISC_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: '#1C0E06',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 80,
    // 3D depth shadow
    shadowColor: colors.gold,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 24,
  },

  // Vinyl groove rings — concentric circles for vinyl record feel
  groove1: {
    position: 'absolute',
    width: DISC_SIZE * 0.88,
    height: DISC_SIZE * 0.88,
    borderRadius: (DISC_SIZE * 0.88) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  groove2: {
    position: 'absolute',
    width: DISC_SIZE * 0.76,
    height: DISC_SIZE * 0.76,
    borderRadius: (DISC_SIZE * 0.76) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  groove3: {
    position: 'absolute',
    width: DISC_SIZE * 0.64,
    height: DISC_SIZE * 0.64,
    borderRadius: (DISC_SIZE * 0.64) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  groove4: {
    position: 'absolute',
    width: DISC_SIZE * 0.57,
    height: DISC_SIZE * 0.57,
    borderRadius: (DISC_SIZE * 0.57) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(212,162,89,0.25)',
  },

  // Inner label circle — holds the artist photo
  discInner: {
    width: DISC_INNER,
    height: DISC_INNER,
    borderRadius: DISC_INNER / 2,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(212,162,89,0.45)',
  },
  discImage: {
    width: DISC_INNER,
    height: DISC_INNER,
  },
  discPlaceholder: {
    width: DISC_INNER,
    height: DISC_INNER,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Spindle hole in center
  centerDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.gold,
    opacity: 0.85,
  },

  // Hero text
  heroInfo: {
    position: 'absolute',
    bottom: space[5],
    left: space[5],
    right: space[5],
    alignItems: 'center',
  },
  heroName: {
    fontSize: 32,
    fontFamily: 'Inter_700Bold',
    color: colors.paper,
    letterSpacing: -0.6,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroListeners: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(251,246,236,0.55)',
    marginTop: 5,
  },

  // Actions
  actions: {
    flexDirection: 'row',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[4],
  },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space[3],
    borderRadius: radii.pill,
    gap: space[2],
    shadowColor: colors.terra,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space[3],
    borderRadius: radii.pill,
    borderWidth: 1.5,
  },
  btnLabel: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },

  // Bio
  bioCard: {
    marginHorizontal: space[4],
    marginBottom: space[4],
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space[4],
  },

  // Tracks
  sectionTitle: {
    paddingHorizontal: space[4],
    marginBottom: space[2],
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radii.md,
    marginHorizontal: space[2],
  },
  trackNum: {
    width: 20,
    fontSize: 13,
    fontFamily: 'JetBrainsMono_500Medium',
    textAlign: 'center',
  },
});
