import React from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Button } from '../../src/design-system/Button';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { useAlbum, toPlayerTrack } from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { space, radii, colors } from '../../src/design-system/tokens';

const { width: SW } = Dimensions.get('window');

function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function AlbumScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { data: album, isLoading, refetch } = useAlbum(id ?? '');
  const setQueue = usePlayerStore((s) => s.setQueue);
  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);

  function playAll(startIndex = 0) {
    if (!album?.tracks?.length) return;
    setQueue(album.tracks.map(toPlayerTrack), startIndex);
    setIsPlaying(true);
    if (album.tracks[startIndex]?.audio_url) {
      audioService.load(album.tracks[startIndex].audio_url).then(() => audioService.play());
    }
  }

  const totalSec = album?.tracks?.reduce((s, t) => s + t.duration_seconds, 0) ?? 0;
  const totalMin = Math.round(totalSec / 60);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
      >
        {/* Back */}
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Text variant="bodyMed" color={theme.textMuted}>← Back</Text>
        </Pressable>

        {/* Cover */}
        <View style={styles.coverArea}>
          {isLoading ? (
            <Skeleton width={SW - 64} height={SW - 64} borderRadius={radii.xl} />
          ) : (
            <CoverArt uri={album?.cover_url} size={SW - 64} borderRadius={radii.xl} />
          )}
        </View>

        {/* Info */}
        <View style={styles.info}>
          {isLoading ? (
            <>
              <Skeleton height={28} width="75%" style={{ marginBottom: 8 }} />
              <Skeleton height={16} width="45%" />
            </>
          ) : (
            <>
              <Text variant="headline">{album?.title ?? '—'}</Text>
              <Pressable
                onPress={() => album?.artists?.id && router.push(`/artist/${album.artists.id}` as any)}
                accessibilityRole="link"
                accessibilityLabel={`View artist ${album?.artists?.stage_name}`}
              >
                <Text variant="bodyMed" color={theme.accent}>
                  {album?.artists?.stage_name ?? '—'}
                </Text>
              </Pressable>
              <Text variant="caption" color={theme.textMuted} style={{ marginTop: 4 }}>
                {album?.kind?.toUpperCase()} · {album?.released_at?.slice(0, 4)} · {album?.tracks?.length ?? 0} tracks · {totalMin} min
              </Text>
            </>
          )}
        </View>

        {/* Play / Shuffle */}
        <View style={styles.actions}>
          <Button label="▶  Play" onPress={() => playAll(0)} style={{ flex: 1 }} />
          <Button label="⇄  Shuffle" variant="secondary" onPress={() => playAll(0)} style={{ flex: 1 }} />
        </View>

        {/* Track list */}
        <View style={styles.trackList}>
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <View key={i} style={styles.trackRow}>
                  <Skeleton width={32} height={16} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton height={14} width="65%" />
                    <Skeleton height={11} width="40%" />
                  </View>
                  <Skeleton width={36} height={14} />
                </View>
              ))
            : album?.tracks?.map((t, i) => (
                <Pressable
                  key={t.id}
                  style={styles.trackRow}
                  onPress={() => playAll(i)}
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${t.title}`}
                >
                  <Text variant="mono" color={theme.textMuted} style={{ width: 28 }}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMed" numberOfLines={1}>{t.title}</Text>
                    {t.explicit && (
                      <View style={[styles.explicitBadge, { backgroundColor: theme.border }]}>
                        <Text variant="label" color={theme.textMuted}>E</Text>
                      </View>
                    )}
                  </View>
                  <Text variant="caption" color={theme.textMuted}>
                    {fmtDuration(t.duration_seconds)}
                  </Text>
                </Pressable>
              ))}
        </View>

        <View style={{ height: space[8] }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backBtn: { paddingHorizontal: space[4], paddingVertical: space[3] },
  coverArea: { alignItems: 'center', paddingHorizontal: 32, marginBottom: space[4] },
  info: { paddingHorizontal: space[4], gap: 4, marginBottom: space[4] },
  actions: {
    flexDirection: 'row',
    gap: space[3],
    paddingHorizontal: space[4],
    marginBottom: space[5],
  },
  trackList: { paddingHorizontal: space[4] },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  explicitBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
    marginTop: 2,
  },
});
