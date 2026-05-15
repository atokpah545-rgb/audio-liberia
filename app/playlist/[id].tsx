import React from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { CoverArt } from '../../src/components/CoverArt';
import { Skeleton } from '../../src/components/Skeleton';
import {
  usePlaylistTracks,
  toPlayerTrack,
} from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { space, radii, colors } from '../../src/design-system/tokens';
import { fmtDuration } from '../../src/features/catalog/mockData';

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const setQueue = usePlayerStore((s) => s.setQueue);

  const { data: tracks = [], isLoading, refetch } = usePlaylistTracks(id ?? null);

  const totalDurationSec = tracks.reduce((s, t) => s + (t.duration_seconds ?? 0), 0);

  function playAll(startIndex = 0) {
    if (!tracks.length) return;
    setQueue(tracks.map(toPlayerTrack), startIndex);
    const t = tracks[startIndex];
    if (t?.audio_url) {
      audioService.load(t.audio_url).then(() => audioService.play());
      router.push(`/player/${t.id}` as any);
    }
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
          <Ionicons name="chevron-back" size={24} color={theme.text} />
        </Pressable>
        <Text variant="subtitle" numberOfLines={1} style={{ flex: 1, marginLeft: space[3] }}>
          Playlist
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />
        }
      >
        {/* Cover mosaic / placeholder */}
        <View style={styles.coverWrap}>
          {tracks.length > 0 && tracks[0]?.cover_url ? (
            <CoverArt
              uri={tracks[0].cover_url ?? tracks[0].albums?.cover_url}
              size={180}
              borderRadius={radii.xl}
            />
          ) : (
            <View style={[styles.coverPlaceholder, { backgroundColor: theme.surface }]}>
              <Ionicons name="musical-notes" size={64} color={theme.accent} />
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.info}>
          <Text style={{ fontSize: 13, color: theme.textMuted, fontFamily: 'Inter_400Regular' }}>
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
            {totalDurationSec > 0 ? ` · ${fmtDuration(totalDurationSec)}` : ''}
          </Text>
        </View>

        {/* Play button */}
        {tracks.length > 0 && (
          <View style={styles.actions}>
            <Pressable
              style={[styles.playBtn, { backgroundColor: theme.accent }]}
              onPress={() => playAll(0)}
              accessibilityRole="button"
              accessibilityLabel="Play all"
            >
              <Ionicons name="play" size={18} color={colors.white} style={{ marginLeft: 2 }} />
              <Text variant="bodyMed" color={colors.white}>Play all</Text>
            </Pressable>
          </View>
        )}

        {/* Tracks */}
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={styles.trackRow}>
              <Skeleton width={48} height={48} borderRadius={radii.md} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton height={14} width="65%" />
                <Skeleton height={11} width="40%" />
              </View>
              <Skeleton width={36} height={13} />
            </View>
          ))
        ) : tracks.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="musical-notes-outline" size={48} color={theme.textMuted} />
            <Text
              variant="bodyMed"
              color={theme.textMuted}
              style={{ marginTop: space[3], textAlign: 'center' }}
            >
              {'This playlist is empty.\nAdd tracks from any song screen.'}
            </Text>
          </View>
        ) : (
          tracks.map((t, i) => (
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
                  {t.artists?.stage_name ?? '—'}
                </Text>
              </View>
              <Text variant="caption" color={theme.textMuted}>
                {fmtDuration(t.duration_seconds)}
              </Text>
            </Pressable>
          ))
        )}

        <View style={{ height: 120 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  coverWrap: {
    alignItems: 'center',
    marginTop: space[4],
    marginBottom: space[4],
  },
  coverPlaceholder: {
    width: 180,
    height: 180,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    alignItems: 'center',
    marginBottom: space[4],
  },
  actions: {
    paddingHorizontal: space[4],
    marginBottom: space[4],
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space[3],
    borderRadius: radii.pill,
    gap: space[2],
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
  empty: {
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: space[6],
  },
});
