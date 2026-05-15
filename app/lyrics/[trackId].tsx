import React, { useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Pressable,
  Image,
  ListRenderItemInfo,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '../../src/design-system/Text';
import { space, radii, colors } from '../../src/design-system/tokens';
import { useNowPlaying, usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { useTrackLyrics } from '../../src/features/catalog/useCatalog';

// ── LRC parser ──────────────────────────────────────────────────────────
interface LrcLine {
  timeMs: number;
  text: string;
}

function parseLrc(raw: string): LrcLine[] {
  const lines: LrcLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    const min = parseInt(m[1], 10);
    const sec = parseInt(m[2], 10);
    const ms = parseInt((m[3] ?? '0').padEnd(3, '0').slice(0, 3), 10);
    const text = m[4].trim();
    lines.push({ timeMs: min * 60_000 + sec * 1_000 + ms, text });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

function isLrc(raw: string): boolean {
  return /\[\d{1,2}:\d{2}/.test(raw);
}

function plainLines(raw: string): LrcLine[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((text, i) => ({ timeMs: -1 - i, text }));
}

function getActiveIndex(lines: LrcLine[], positionMs: number): number {
  if (!lines.length) return -1;
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeMs < 0) continue; // plain text — no active tracking
    if (lines[i].timeMs <= positionMs) idx = i;
    else break;
  }
  return idx;
}

// ── Mini controls ───────────────────────────────────────────────────────
function MiniControls() {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playNext  = usePlayerStore((s) => s.playNext);
  const playPrev  = usePlayerStore((s) => s.playPrev);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const progress = durationMs > 0 ? positionMs / durationMs : 0;

  function fmtTime(ms: number) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  return (
    <View style={styles.miniControls}>
      {/* Progress bar */}
      <View style={styles.progressBg}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>
      <View style={styles.timeRow}>
        <Text variant="caption" color="rgba(255,255,255,0.5)">{fmtTime(positionMs)}</Text>
        <Text variant="caption" color="rgba(255,255,255,0.5)">{fmtTime(durationMs)}</Text>
      </View>
      {/* Buttons */}
      <View style={styles.controlRow}>
        <Pressable
          onPress={() => { playPrev(); audioService.seekTo(0); }}
          hitSlop={12}
          accessibilityLabel="Previous"
        >
          <Text style={styles.controlIcon}>⏮</Text>
        </Pressable>
        <Pressable
          style={styles.playBtn}
          onPress={() => audioService.togglePlay()}
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          <Text style={styles.playIcon}>{isPlaying ? '⏸' : '▶'}</Text>
        </Pressable>
        <Pressable onPress={playNext} hitSlop={12} accessibilityLabel="Next">
          <Text style={styles.controlIcon}>⏭</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ── Lyric line row ─────────────────────────────────────────────────────
interface LineProps {
  line: LrcLine;
  state: 'active' | 'past' | 'future';
  onPress: () => void;
  isSynced: boolean;
}

function LyricLineRow({ line, state, onPress, isSynced }: LineProps) {
  const opacity = useSharedValue(state === 'active' ? 1 : state === 'past' ? 0.35 : 0.55);
  const scale   = useSharedValue(state === 'active' ? 1 : 0.96);

  useEffect(() => {
    opacity.value = withTiming(
      state === 'active' ? 1 : state === 'past' ? 0.35 : 0.55,
      { duration: 300 }
    );
    scale.value = withTiming(state === 'active' ? 1 : 0.96, { duration: 300 });
  }, [state]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!line.text) {
    return <View style={{ height: space[4] }} />;
  }

  return (
    <Pressable onPress={onPress} disabled={!isSynced || line.timeMs < 0}>
      <Animated.View style={[styles.lineWrap, animStyle]}>
        <Text
          style={[
            styles.lyricText,
            state === 'active' && styles.lyricActive,
          ]}
        >
          {line.text}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Main screen ─────────────────────────────────────────────────────────
export default function LyricsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { trackId } = useLocalSearchParams<{ trackId: string }>();

  const track    = useNowPlaying();
  const position = usePlayerStore((s) => s.positionMs);

  const { data: lyricsRaw, isLoading } = useTrackLyrics(trackId ?? track?.id ?? null);

  const listRef = useRef<FlatList>(null);
  const lastScrolledIdx = useRef(-1);

  const { lines, isSynced } = useMemo(() => {
    if (!lyricsRaw) return { lines: [], isSynced: false };
    if (isLrc(lyricsRaw)) {
      return { lines: parseLrc(lyricsRaw), isSynced: true };
    }
    return { lines: plainLines(lyricsRaw), isSynced: false };
  }, [lyricsRaw]);

  const activeIdx = useMemo(
    () => (isSynced ? getActiveIndex(lines, position) : -1),
    [lines, position, isSynced]
  );

  // Auto-scroll to active line
  useEffect(() => {
    if (!isSynced || activeIdx < 0 || activeIdx === lastScrolledIdx.current) return;
    lastScrolledIdx.current = activeIdx;
    try {
      listRef.current?.scrollToIndex({
        index: activeIdx,
        animated: true,
        viewPosition: 0.35,
      });
    } catch {
      // scrollToIndex can throw if list hasn't rendered yet
    }
  }, [activeIdx, isSynced]);

  const handleLineTap = useCallback((line: LrcLine) => {
    if (line.timeMs >= 0) {
      audioService.seekTo(line.timeMs);
    }
  }, []);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<LrcLine>) => {
      const state =
        !isSynced ? 'future'
        : index === activeIdx ? 'active'
        : index < activeIdx ? 'past'
        : 'future';
      return (
        <LyricLineRow
          line={item}
          state={state}
          onPress={() => handleLineTap(item)}
          isSynced={isSynced}
        />
      );
    },
    [activeIdx, isSynced, handleLineTap]
  );

  const keyExtractor = useCallback((_: LrcLine, i: number) => String(i), []);

  const coverSrc = track?.coverUrl ? { uri: track.coverUrl } : null;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />

      {/* Full-screen blurred cover background */}
      {coverSrc ? (
        <Image
          source={coverSrc}
          style={StyleSheet.absoluteFill}
          blurRadius={Platform.OS === 'android' ? 18 : 40}
          resizeMode="cover"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0d0d0d' }]} />
      )}
      {/* Dark overlay for readability */}
      <View style={[StyleSheet.absoluteFill, styles.overlay]} />

      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top > 0 ? 0 : space[2] }]}>
          <Pressable
            onPress={() => router.back()}
            style={styles.closeBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close lyrics"
          >
            <Text style={styles.closeIcon}>⌄</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.headerLabel}>LYRICS</Text>
            {track && (
              <Text style={styles.headerTitle} numberOfLines={1}>
                {track.title}
              </Text>
            )}
          </View>
          <View style={{ width: 44 }} />
        </View>

        {/* Lyrics list */}
        {isLoading ? (
          <View style={styles.centerState}>
            <Text style={styles.stateText}>Loading lyrics…</Text>
          </View>
        ) : !lyricsRaw ? (
          <View style={styles.centerState}>
            <Text style={{ fontSize: 52, marginBottom: space[4] }}>🎵</Text>
            <Text style={styles.emptyTitle}>No lyrics yet</Text>
            <Text style={styles.emptyBody}>
              The artist hasn't added lyrics for this track.
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={lines}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: 200 + insets.bottom },
            ]}
            showsVerticalScrollIndicator={false}
            onScrollToIndexFailed={() => {}}
            scrollEventThrottle={16}
          />
        )}
      </SafeAreaView>

      {/* Mini player pinned at bottom */}
      {track && (
        <View style={[styles.miniWrap, { paddingBottom: insets.bottom + space[2] }]}>
          {/* Track info */}
          <View style={styles.nowPlayingRow}>
            {coverSrc && (
              <Image
                source={coverSrc}
                style={styles.miniCover}
                resizeMode="cover"
              />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.miniTitle} numberOfLines={1}>{track.title}</Text>
              <Text style={styles.miniArtist} numberOfLines={1}>{track.artistName}</Text>
            </View>
          </View>
          <MiniControls />
        </View>
      )}
    </View>
  );
}

const CTRL_COLOR = 'rgba(255,255,255,0.9)';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },

  overlay: {
    backgroundColor: 'rgba(0,0,0,0.62)',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    fontSize: 28,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 32,
  },
  headerLabel: {
    fontSize: 10,
    letterSpacing: 2.5,
    color: 'rgba(255,255,255,0.5)',
    fontFamily: 'Inter_400Regular',
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    fontFamily: 'Inter_500Medium',
  },

  // Lyrics
  listContent: {
    paddingHorizontal: space[6],
    paddingTop: space[4],
  },
  lineWrap: {
    paddingVertical: space[2],
  },
  lyricText: {
    fontSize: 22,
    lineHeight: 32,
    color: '#fff',
    fontFamily: 'BricolageGrotesque_400Regular',
    letterSpacing: -0.3,
  },
  lyricActive: {
    fontSize: 26,
    lineHeight: 36,
    fontFamily: 'BricolageGrotesque_700Bold',
    color: '#fff',
  },

  // States
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[8],
  },
  stateText: {
    color: 'rgba(255,255,255,0.5)',
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  emptyTitle: {
    fontSize: 20,
    color: '#fff',
    fontFamily: 'BricolageGrotesque_600SemiBold',
    marginBottom: space[2],
  },
  emptyBody: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
  },

  // Mini player
  miniWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingTop: space[3],
    paddingHorizontal: space[5],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  nowPlayingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginBottom: space[3],
  },
  miniCover: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
  },
  miniTitle: {
    fontSize: 14,
    color: '#fff',
    fontFamily: 'Inter_500Medium',
  },
  miniArtist: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  miniControls: {
    paddingBottom: space[2],
  },
  progressBg: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    marginBottom: space[2],
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: space[3],
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space[2],
  },
  controlIcon: {
    fontSize: 24,
    color: CTRL_COLOR,
  },
  playBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    fontSize: 22,
    color: colors.ink,
  },
});
