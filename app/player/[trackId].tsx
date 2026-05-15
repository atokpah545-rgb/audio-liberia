import React, {
  useEffect, useRef, useState, useCallback, useMemo,
} from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  Dimensions,
  Image,
  ScrollView,
  FlatList,
  Animated as RNAnimated,
  Modal,
  Share,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withSpring,
  Easing,
} from 'react-native-reanimated';

import { useNowPlaying, usePlayerStore, type Track } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { Text } from '../../src/design-system/Text';
import { CoverArt } from '../../src/components/CoverArt';
import { Waveform } from '../../src/components/Waveform';
import { colors, space, radii } from '../../src/design-system/tokens';
import { useTheme } from '../../src/design-system/ThemeContext';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/hooks/useAuth';
import {
  useLikes,
  useToggleLike,
  useTrackLyrics,
  useUserPlaylists,
  useAddToPlaylist,
} from '../../src/features/catalog/useCatalog';
import { useDownloadsStore } from '../../src/stores/downloads';

const { width: SW, height: SH } = Dimensions.get('window');
const COVER_SIZE = SW - 56;
const WAVEFORM_W = SW - space[5] * 2;

function fmtTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

// ── LRC timestamp parser ───────────────────────────────────────────────
interface LyricLine {
  timeMs: number;
  text: string;
}

function parseLRC(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const line of raw.split('\n')) {
    // Match [mm:ss.xx] or [mm:ss.xxx]
    const m = /\[(\d{1,2}):(\d{2})\.(\d{2,3})\](.+)/.exec(line.trim());
    if (!m) continue;
    const timeMs =
      parseInt(m[1]) * 60_000 +
      parseInt(m[2]) * 1_000 +
      (m[3].length === 2 ? parseInt(m[3]) * 10 : parseInt(m[3]));
    const text = m[4].trim();
    if (text) lines.push({ timeMs, text });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

function isLRC(raw: string) {
  return /\[\d{1,2}:\d{2}\.\d+\]/.test(raw);
}

// ── Haptic press button ────────────────────────────────────────────────
function IconButton({
  onPress, children, size = 48,
}: { onPress: () => void; children: React.ReactNode; size?: number }) {
  const sc = useSharedValue(1);
  const s = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  const AP = Animated.createAnimatedComponent(Pressable);
  return (
    <AP
      onPressIn={() => { sc.value = withSpring(0.83, { damping: 15 }); }}
      onPressOut={() => { sc.value = withSpring(1, { damping: 15 }); }}
      onPress={onPress}
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, s]}
    >
      {children}
    </AP>
  );
}

// ── Play / Pause orb ───────────────────────────────────────────────────
function PlayButton({ isPlaying, onPress }: { isPlaying: boolean; onPress: () => void }) {
  const sc = useSharedValue(1);
  const glow = useSharedValue(0.55);
  useEffect(() => {
    glow.value = isPlaying
      ? withRepeat(
          withSequence(
            withTiming(0.9, { duration: 1100, easing: Easing.inOut(Easing.sin) }),
            withTiming(0.55, { duration: 1100, easing: Easing.inOut(Easing.sin) })
          ), -1, true
        )
      : withTiming(0.55, { duration: 300 });
  }, [isPlaying]);
  const s = useAnimatedStyle(() => ({
    transform: [{ scale: sc.value }],
    shadowOpacity: glow.value,
  }));
  const AP = Animated.createAnimatedComponent(Pressable);
  return (
    <AP
      onPressIn={() => { sc.value = withSpring(0.88, { damping: 12 }); }}
      onPressOut={() => { sc.value = withSpring(1, { damping: 12 }); }}
      onPress={onPress}
      style={[styles.playBtn, s]}
      accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
    >
      <Ionicons
        name={isPlaying ? 'pause' : 'play'}
        size={34}
        color={colors.paper}
        style={isPlaying ? undefined : { marginLeft: 4 }}
      />
    </AP>
  );
}

// ── Apple Music–style lyrics scroll ───────────────────────────────────
function LyricsScroll({
  lines,
  currentIndex,
  positionMs,
}: { lines: LyricLine[]; currentIndex: number; positionMs: number }) {
  const flatRef = useRef<FlatList>(null);
  const prevIndex = useRef(-1);

  useEffect(() => {
    if (currentIndex === prevIndex.current || lines.length === 0) return;
    prevIndex.current = currentIndex;
    try {
      flatRef.current?.scrollToIndex({
        index: Math.max(0, currentIndex - 1),
        animated: true,
        viewPosition: 0.25,
      });
    } catch {}
  }, [currentIndex, lines.length]);

  const renderLine = useCallback(({ item, index }: { item: LyricLine; index: number }) => {
    const delta = index - currentIndex;
    const isCurrent = delta === 0;
    const isNear = delta === 1 || delta === -1;

    const opacity = isCurrent ? 1 : isNear ? 0.45 : Math.max(0.12, 0.45 - Math.abs(delta) * 0.08);
    const fontSize = isCurrent ? 26 : isNear ? 20 : 17;
    const fontFamily = isCurrent ? 'Inter_700Bold' : 'Inter_400Regular';
    const color = isCurrent ? '#FFFFFF' : 'rgba(255,255,255,0.9)';

    return (
      <Pressable
        onPress={() => { audioService.seekTo(item.timeMs); }}
        style={styles.lyricLine}
        accessibilityRole="button"
        accessibilityLabel={`Seek to: ${item.text}`}
      >
        <RNAnimated.Text
          style={{
            fontSize,
            fontFamily,
            color,
            opacity,
            lineHeight: fontSize * 1.35,
            letterSpacing: -0.3,
          }}
        >
          {item.text}
        </RNAnimated.Text>
      </Pressable>
    );
  }, [currentIndex]);

  return (
    <FlatList
      ref={flatRef}
      data={lines}
      keyExtractor={(_, i) => String(i)}
      renderItem={renderLine}
      contentContainerStyle={styles.lyricsList}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScrollToIndexFailed={(info) => {
        setTimeout(() => {
          flatRef.current?.scrollToIndex({
            index: Math.min(info.index, lines.length - 1),
            animated: true,
            viewPosition: 0.25,
          });
        }, 100);
      }}
    />
  );
}

// ── Plain-text lyrics (no timestamps) ─────────────────────────────────
function PlainLyrics({ text }: { text: string }) {
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={styles.lyricsList}
      showsVerticalScrollIndicator={false}
    >
      <Text
        style={{ fontSize: 18, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.85)', lineHeight: 30 }}
      >
        {text}
      </Text>
    </ScrollView>
  );
}

// ── Track options sheet (3-dot menu) ──────────────────────────────────
function TrackOptionsSheet({
  visible, track, liked, userId, onClose, onLike, onNavigateArtist, onNavigateAlbum,
}: {
  visible: boolean;
  track: Track | null;
  liked: boolean;
  userId: string | null;
  onClose: () => void;
  onLike: () => void;
  onNavigateArtist: () => void;
  onNavigateAlbum: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'main' | 'playlists'>('main');

  const { data: playlists = [] } = useUserPlaylists(userId);
  const addToPlaylist = useAddToPlaylist();
  const downloadsStore = useDownloadsStore();
  const isDownloaded = track ? downloadsStore.isDownloaded(track.id) : false;
  const isDownloading = track ? !!downloadsStore.active[track.id] : false;
  const downloadProgress = track ? (downloadsStore.progress[track.id] ?? 0) : 0;

  function handleClose() {
    setView('main');
    onClose();
  }

  async function handleShare() {
    if (!track) return;
    try {
      await Share.share({ message: `Listening to "${track.title}" by ${track.artistName} on Audio Liberia` });
    } catch {}
    handleClose();
  }

  async function handleAddToPlaylist(playlistId: string) {
    if (!track) return;
    try {
      await addToPlaylist.mutateAsync({ playlistId, trackId: track.id });
      Alert.alert('Added', 'Track added to playlist.');
    } catch {
      Alert.alert('Error', 'Could not add to playlist.');
    }
    handleClose();
  }

  const options = [
    {
      icon: liked ? 'heart' : 'heart-outline' as any,
      color: liked ? colors.hibiscus : undefined,
      label: liked ? 'Remove from Library' : 'Save to Library',
      onPress: () => { onLike(); handleClose(); },
    },
    {
      icon: 'add-circle-outline' as any,
      label: 'Add to Playlist',
      onPress: () => setView('playlists'),
    },
    {
      icon: 'share-outline' as any,
      label: 'Share',
      onPress: handleShare,
    },
    ...(track?.artistId ? [{
      icon: 'person-outline' as any,
      label: 'View Artist',
      onPress: () => { onNavigateArtist(); handleClose(); },
    }] : []),
    ...(track?.albumId ? [{
      icon: 'disc-outline' as any,
      label: 'View Album',
      onPress: () => { onNavigateAlbum(); handleClose(); },
    }] : []),
    {
      icon: (isDownloaded ? 'checkmark-circle-outline' : 'download-outline') as any,
      color: isDownloaded ? '#2D9E6B' : undefined,
      label: isDownloaded ? 'Remove Download' : isDownloading ? `Downloading… ${Math.round(downloadProgress * 100)}%` : 'Download',
      onPress: () => {
        if (!track || isDownloading) return;
        handleClose();
        if (isDownloaded) {
          downloadsStore.remove(track.id).catch(() => {
            Alert.alert('Error', 'Could not remove download.');
          });
        } else {
          downloadsStore.download({
            id: track.id,
            title: track.title,
            artistName: track.artistName,
            artistId: track.artistId,
            albumId: track.albumId,
            coverUrl: track.coverUrl ?? null,
            audioUrl: track.audioUrl,
            durationSeconds: track.durationSeconds,
          }).catch(() => {
            Alert.alert('Download failed', 'Could not download track. Check your connection and try again.');
          });
        }
      },
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={optStyles.backdrop} onPress={handleClose} />
      <View style={[optStyles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 16 }]}>
        <View style={[optStyles.handle, { backgroundColor: theme.border }]} />

        {view === 'main' ? (
          <>
            {/* Track preview */}
            {track && (
              <View style={optStyles.trackPreview}>
                <CoverArt uri={track.coverUrl} size={48} borderRadius={10} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="bodyMed" numberOfLines={1}>{track.title}</Text>
                  <Text variant="caption" color={theme.textMuted} numberOfLines={1}>{track.artistName}</Text>
                </View>
              </View>
            )}
            <View style={[optStyles.divider, { backgroundColor: theme.border }]} />

            {/* Options */}
            {options.map((opt) => (
              <Pressable
                key={opt.label}
                style={({ pressed }) => [optStyles.optRow, { opacity: pressed ? 0.6 : 1 }]}
                onPress={opt.onPress}
              >
                <Ionicons
                  name={opt.icon}
                  size={22}
                  color={(opt as any).color ?? theme.text}
                  style={{ width: 28 }}
                />
                <Text
                  variant="bodyMed"
                  style={{ color: (opt as any).color ?? theme.text }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <Pressable style={optStyles.backRow} onPress={() => setView('main')}>
              <Ionicons name="chevron-back" size={20} color={theme.accent} />
              <Text variant="bodyMed" color={theme.accent}>Add to Playlist</Text>
            </Pressable>
            <View style={[optStyles.divider, { backgroundColor: theme.border }]} />

            {playlists.length === 0 ? (
              <View style={optStyles.emptyPlaylists}>
                <Text variant="caption" color={theme.textMuted}>
                  No playlists yet. Create one in Your Library.
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                {playlists.map((pl) => (
                  <Pressable
                    key={pl.id}
                    style={({ pressed }) => [optStyles.optRow, { opacity: pressed ? 0.6 : 1 }]}
                    onPress={() => handleAddToPlaylist(pl.id)}
                  >
                    <Ionicons name="musical-notes" size={20} color={theme.accent} style={{ width: 28 }} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyMed" numberOfLines={1}>{pl.title}</Text>
                      <Text variant="caption" color={theme.textMuted}>
                        {pl.is_public ? 'Public' : 'Private'}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </>
        )}
      </View>
    </Modal>
  );
}

const optStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    alignSelf: 'center', marginBottom: 16,
  },
  trackPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  divider: { height: StyleSheet.hairlineWidth, marginBottom: 8 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  emptyPlaylists: {
    paddingVertical: 24,
    alignItems: 'center',
  },
});

// ── Queue panel ────────────────────────────────────────────────────────
function QueuePanel({
  visible, queue, currentIndex, onClose, onSelect,
}: {
  visible: boolean; queue: Track[]; currentIndex: number;
  onClose: () => void; onSelect: (i: number) => void;
}) {
  const slideY = useRef(new RNAnimated.Value(SH)).current;
  useEffect(() => {
    RNAnimated.spring(slideY, {
      toValue: visible ? 0 : SH, useNativeDriver: true, damping: 22, stiffness: 220,
    }).start();
  }, [visible]);
  if (!visible) return null;
  return (
    <View style={StyleSheet.absoluteFillObject}>
      <Pressable style={styles.panelBackdrop} onPress={onClose} />
      <RNAnimated.View style={[styles.panel, { transform: [{ translateY: slideY }] }]}>
        <View style={styles.panelHandle} />
        <View style={styles.panelHeader}>
          <Text variant="subtitle" color={colors.paper}>Up Next</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={22} color="rgba(251,246,236,0.6)" />
          </Pressable>
        </View>
        <Text variant="label" color="rgba(251,246,236,0.4)" style={styles.queueSection}>NOW PLAYING</Text>
        {queue[currentIndex] && (
          <View style={styles.queueRow}>
            <CoverArt uri={queue[currentIndex].coverUrl} size={44} borderRadius={radii.md} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMed" color={colors.terra} numberOfLines={1}>{queue[currentIndex].title}</Text>
              <Text variant="caption" color="rgba(251,246,236,0.45)" numberOfLines={1}>{queue[currentIndex].artistName}</Text>
            </View>
            <Ionicons name="musical-note" size={16} color={colors.terra} />
          </View>
        )}
        {queue.slice(currentIndex + 1).length > 0 && (
          <>
            <Text variant="label" color="rgba(251,246,236,0.4)" style={styles.queueSection}>NEXT UP</Text>
            <FlatList
              data={queue.slice(currentIndex + 1)}
              keyExtractor={(_, i) => String(i)}
              renderItem={({ item, index }) => (
                <Pressable style={styles.queueRow} onPress={() => { onSelect(currentIndex + 1 + index); onClose(); }}>
                  <CoverArt uri={item.coverUrl} size={44} borderRadius={radii.md} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMed" numberOfLines={1}>{item.title}</Text>
                    <Text variant="caption" color="rgba(251,246,236,0.45)" numberOfLines={1}>{item.artistName}</Text>
                  </View>
                </Pressable>
              )}
              style={{ maxHeight: SH * 0.38 }}
            />
          </>
        )}
        {queue.slice(currentIndex + 1).length === 0 && (
          <View style={styles.emptyPanel}>
            <Ionicons name="list-outline" size={44} color="rgba(251,246,236,0.15)" />
            <Text variant="bodyMed" color="rgba(251,246,236,0.35)" style={{ marginTop: space[3] }}>Nothing up next</Text>
          </View>
        )}
      </RNAnimated.View>
    </View>
  );
}

// ── Main player ────────────────────────────────────────────────────────
export default function PlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const track      = useNowPlaying();
  const isPlaying  = usePlayerStore((s) => s.isPlaying);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const isShuffle  = usePlayerStore((s) => s.isShuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const queue      = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const playNext   = usePlayerStore((s) => s.playNext);
  const playPrev   = usePlayerStore((s) => s.playPrev);
  const setQueue   = usePlayerStore((s) => s.setQueue);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat   = usePlayerStore((s) => s.cycleRepeat);

  const { user } = useAuth();
  const { data: likedIds = [] } = useLikes(user?.id ?? null);
  const toggleLike = useToggleLike(user?.id ?? null);
  const liked = track ? likedIds.includes(track.id) : false;

  const { data: rawLyrics } = useTrackLyrics(track?.id ?? null);

  const [peaks, setPeaks] = useState<number[]>(() =>
    Array.from({ length: 80 }, (_, i) => 0.2 + 0.6 * Math.abs(Math.sin(i * 0.31 + 0.4)))
  );
  // 'art' | 'lyrics'
  const [viewMode, setViewMode] = useState<'art' | 'lyrics'>('art');
  const [showQueue, setShowQueue] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  // Parsed LRC lines
  const parsedLines = useMemo<LyricLine[]>(() => {
    if (!rawLyrics) return [];
    if (isLRC(rawLyrics)) return parseLRC(rawLyrics);
    return [];
  }, [rawLyrics]);

  const hasTimedLyrics = parsedLines.length > 0;
  const hasPlainLyrics = !!rawLyrics && !hasTimedLyrics;

  // Current lyric line index
  const currentLineIndex = useMemo(() => {
    if (!hasTimedLyrics) return 0;
    let idx = 0;
    for (let i = 0; i < parsedLines.length; i++) {
      if (positionMs >= parsedLines[i].timeMs) idx = i;
      else break;
    }
    return idx;
  }, [positionMs, parsedLines, hasTimedLyrics]);

  // Transition: art ↔ lyrics
  const artOpacity = useSharedValue(1);
  const artScale   = useSharedValue(1);
  const lyrOpacity = useSharedValue(0);

  useEffect(() => {
    if (viewMode === 'lyrics') {
      artOpacity.value = withTiming(0, { duration: 220 });
      artScale.value   = withTiming(0.88, { duration: 220 });
      lyrOpacity.value = withTiming(1, { duration: 300 });
    } else {
      artOpacity.value = withTiming(1, { duration: 280 });
      artScale.value   = withTiming(1, { duration: 280 });
      lyrOpacity.value = withTiming(0, { duration: 180 });
    }
  }, [viewMode]);

  const artStyle = useAnimatedStyle(() => ({
    opacity: artOpacity.value,
    transform: [{ scale: artScale.value }],
  }));
  const lyrStyle = useAnimatedStyle(() => ({
    opacity: lyrOpacity.value,
  }));

  const coverScale = useSharedValue(0.94);
  const coverStyle = useAnimatedStyle(() => ({ transform: [{ scale: coverScale.value }] }));

  useEffect(() => {
    if (!track?.id) return;
    supabase
      .from('tracks').select('waveform_peaks').eq('id', track.id).single()
      .then(({ data }) => {
        const d = data as { waveform_peaks: number[] | null } | null;
        if (d?.waveform_peaks?.length) setPeaks(d.waveform_peaks);
      });
  }, [track?.id]);

  useEffect(() => {
    if (!track?.audioUrl) return;
    setViewMode('art');
    coverScale.value = 0.92;
    coverScale.value = withSpring(1, { damping: 14, stiffness: 110 });
    if (audioService.getCurrentUrl() === track.audioUrl) {
      audioService.play();
    } else {
      audioService.load(track.audioUrl).then(() => audioService.play());
    }
  }, [track?.id]);
  // Play logging is handled by audioService.logPlay() — no useEffect needed here.

  const progress = durationMs > 0 ? positionMs / durationMs : 0;
  const handleSeek = useCallback((p: number) => { audioService.seekTo(p * durationMs); }, [durationMs]);

  function jumpTo(index: number) {
    setQueue(queue, index);
    const t = queue[index];
    if (t) audioService.load(t.audioUrl).then(() => audioService.play());
  }

  const repeatActive = repeatMode !== 'off';

  if (!track) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <Ionicons name="musical-notes-outline" size={52} color="rgba(255,255,255,0.2)" />
        <Text variant="body" color="rgba(255,255,255,0.4)" style={{ marginTop: space[3] }}>Nothing playing</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Blurred album art background */}
      {track.coverUrl ? (
        <Image
          source={{ uri: track.coverUrl }}
          style={StyleSheet.absoluteFillObject}
          blurRadius={30}
          resizeMode="cover"
        />
      ) : null}
      <View style={[StyleSheet.absoluteFillObject, styles.overlay]} />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerBtn}>
            <Ionicons name="chevron-down" size={28} color="rgba(251,246,236,0.8)" />
          </Pressable>

          {/* In lyrics mode: mini album + song name in center */}
          {viewMode === 'lyrics' ? (
            <Pressable onPress={() => setViewMode('art')} style={styles.headerMini}>
              <CoverArt uri={track.coverUrl} size={36} borderRadius={8} />
              <View style={{ flex: 1, marginLeft: space[2] }}>
                <Text style={styles.miniTitle} numberOfLines={1}>{track.title}</Text>
                <Text style={styles.miniArtist} numberOfLines={1}>{track.artistName}</Text>
              </View>
            </Pressable>
          ) : (
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.nowPlayingLabel}>NOW PLAYING</Text>
            </View>
          )}

          <Pressable hitSlop={12} style={styles.headerBtn} onPress={() => setShowOptions(true)}>
            <Ionicons name="ellipsis-horizontal" size={22} color="rgba(251,246,236,0.7)" />
          </Pressable>
        </View>

        {/* ── Middle section: album art OR lyrics ── */}
        <View style={styles.middle}>

          {/* Album art layer */}
          <Animated.View
            pointerEvents={viewMode === 'art' ? 'auto' : 'none'}
            style={[StyleSheet.absoluteFillObject, artStyle, { alignItems: 'center', justifyContent: 'center' }]}
          >
            <Animated.View style={[styles.coverWrap, coverStyle]}>
              <CoverArt uri={track.coverUrl} size={COVER_SIZE} borderRadius={20} style={styles.coverShadow} />
            </Animated.View>
          </Animated.View>

          {/* Lyrics layer */}
          <Animated.View
            pointerEvents={viewMode === 'lyrics' ? 'auto' : 'none'}
            style={[StyleSheet.absoluteFillObject, lyrStyle]}
          >
            {hasTimedLyrics ? (
              <LyricsScroll
                lines={parsedLines}
                currentIndex={currentLineIndex}
                positionMs={positionMs}
              />
            ) : hasPlainLyrics ? (
              <PlainLyrics text={rawLyrics!} />
            ) : (
              <View style={styles.noLyrics}>
                <Ionicons name="musical-notes-outline" size={48} color="rgba(251,246,236,0.15)" />
                <Text variant="bodyMed" color="rgba(251,246,236,0.35)" style={{ marginTop: space[3] }}>
                  No lyrics for this track
                </Text>
                <Text variant="caption" color="rgba(251,246,236,0.22)" style={{ marginTop: 4, textAlign: 'center' }}>
                  The artist hasn't added lyrics yet.
                </Text>
              </View>
            )}
          </Animated.View>
        </View>

        {/* ── Track info + like (hidden in lyrics mode) ── */}
        {viewMode === 'art' && (
          <View style={styles.infoRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.trackTitle} numberOfLines={1}>{track.title}</Text>
              <Text style={styles.trackArtist} numberOfLines={1}>{track.artistName}</Text>
            </View>
            <Pressable
              onPress={() => toggleLike.mutate({ trackId: track.id, liked })}
              hitSlop={12}
              style={styles.likeBtn}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={24}
                color={liked ? colors.hibiscus : 'rgba(251,246,236,0.5)'}
              />
            </Pressable>
          </View>
        )}

        {/* ── Waveform + time (art mode) / thin progress bar (lyrics mode) ── */}
        <View style={styles.progressSection}>
          {viewMode === 'art' ? (
            <>
              <Waveform peaks={peaks} progress={progress} width={WAVEFORM_W} height={44} onSeek={handleSeek} />
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{fmtTime(positionMs)}</Text>
                <Text style={styles.timeText}>{fmtTime(durationMs)}</Text>
              </View>
            </>
          ) : (
            <>
              {/* Thin scrubber bar in lyrics mode */}
              <Pressable onPress={(e) => {
                const pct = e.nativeEvent.locationX / WAVEFORM_W;
                handleSeek(Math.min(1, Math.max(0, pct)));
              }} style={styles.thinScrubberHit}>
                <View style={styles.thinTrack}>
                  <View style={[styles.thinFill, { width: progress * WAVEFORM_W }]} />
                  <View style={[styles.thinThumb, { left: progress * WAVEFORM_W - 8 }]} />
                </View>
              </Pressable>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{fmtTime(positionMs)}</Text>
                <Text style={[styles.timeText, { color: 'rgba(251,246,236,0.35)' }]}>
                  -{fmtTime(Math.max(0, durationMs - positionMs))}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* ── Main controls ── */}
        <View style={styles.controlsRow}>
          <IconButton onPress={toggleShuffle} size={44}>
            <View>
              <Ionicons name="shuffle" size={22} color={isShuffle ? colors.terra : 'rgba(251,246,236,0.45)'} />
              {isShuffle && <View style={styles.activeDot} />}
            </View>
          </IconButton>

          <IconButton onPress={() => playPrev()} size={52}>
            <Ionicons name="play-skip-back" size={30} color="rgba(251,246,236,0.92)" />
          </IconButton>

          <PlayButton isPlaying={isPlaying} onPress={() => audioService.togglePlay()} />

          <IconButton onPress={playNext} size={52}>
            <Ionicons name="play-skip-forward" size={30} color="rgba(251,246,236,0.92)" />
          </IconButton>

          <IconButton onPress={cycleRepeat} size={44}>
            <View>
              <Ionicons name="repeat" size={22} color={repeatActive ? colors.terra : 'rgba(251,246,236,0.45)'} />
              {repeatMode === 'one' && (
                <View style={styles.repeatOneBadge}>
                  <Text style={styles.repeatOneText}>1</Text>
                </View>
              )}
              {repeatActive && repeatMode !== 'one' && <View style={styles.activeDot} />}
            </View>
          </IconButton>
        </View>

        {/* ── Secondary row ── */}
        <View style={[styles.secondaryRow, { paddingBottom: insets.bottom > 0 ? 4 : space[3] }]}>
          <Pressable onPress={() => setShowQueue(true)} style={styles.secondaryBtn} hitSlop={10}>
            <Ionicons name="list" size={20} color="rgba(251,246,236,0.55)" />
            <Text style={styles.secondaryLabel}>Queue</Text>
          </Pressable>

          <Pressable
            onPress={() => setViewMode(viewMode === 'lyrics' ? 'art' : 'lyrics')}
            style={styles.secondaryBtn}
            hitSlop={10}
          >
            <Ionicons
              name="text"
              size={20}
              color={viewMode === 'lyrics' ? colors.terra : 'rgba(251,246,236,0.55)'}
            />
            <Text style={[styles.secondaryLabel, viewMode === 'lyrics' && { color: colors.terra }]}>
              Lyrics
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <QueuePanel
        visible={showQueue}
        queue={queue}
        currentIndex={currentIndex}
        onClose={() => setShowQueue(false)}
        onSelect={jumpTo}
      />

      <TrackOptionsSheet
        visible={showOptions}
        track={track}
        liked={liked}
        userId={user?.id ?? null}
        onClose={() => setShowOptions(false)}
        onLike={() => track && toggleLike.mutate({ trackId: track.id, liked })}
        onNavigateArtist={() => track?.artistId && router.push(`/artist/${track.artistId}` as any)}
        onNavigateAlbum={() => track?.albumId && router.push(`/album/${track.albumId}` as any)}
      />
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#160B08' },
  overlay: { backgroundColor: 'rgba(10,4,2,0.80)' },
  safe: { flex: 1 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingTop: space[1],
    paddingBottom: space[1],
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  nowPlayingLabel: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    letterSpacing: 2,
    color: 'rgba(251,246,236,0.45)',
  },
  headerMini: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space[2],
  },
  miniTitle: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: colors.paper,
    letterSpacing: -0.2,
  },
  miniArtist: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(251,246,236,0.5)',
  },

  // Middle (album art / lyrics)
  middle: { flex: 1, position: 'relative' },

  // Cover art
  coverWrap: { alignItems: 'center', paddingHorizontal: 28 },
  coverShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.65,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 16 },
    elevation: 22,
  },

  // Track info
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[5],
    marginTop: space[3],
    marginBottom: space[2],
    gap: space[3],
  },
  trackTitle: {
    fontSize: 21,
    fontFamily: 'Inter_700Bold',
    color: colors.paper,
    letterSpacing: -0.4,
  },
  trackArtist: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(251,246,236,0.58)',
    marginTop: 3,
  },
  likeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  // Progress
  progressSection: { paddingHorizontal: space[5], marginBottom: space[2] },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[2] },
  timeText: { fontSize: 12, fontFamily: 'JetBrainsMono_500Medium', color: 'rgba(251,246,236,0.38)' },

  // Thin scrubber (lyrics mode)
  thinScrubberHit: { paddingVertical: 12 },
  thinTrack: {
    height: 4,
    backgroundColor: 'rgba(251,246,236,0.18)',
    borderRadius: 2,
    position: 'relative',
  },
  thinFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.paper,
    borderRadius: 2,
  },
  thinThumb: {
    position: 'absolute',
    top: -6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.paper,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },

  // Controls
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[5],
    marginBottom: space[3],
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.terra,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.terra,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  activeDot: {
    position: 'absolute',
    bottom: -5,
    alignSelf: 'center',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.terra,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.terra,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: { fontSize: 8, color: colors.paper, fontFamily: 'Inter_700Bold' },

  // Secondary
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: space[8],
  },
  secondaryBtn: { alignItems: 'center', gap: 4, paddingHorizontal: space[5], paddingVertical: space[2] },
  secondaryLabel: { fontSize: 11, fontFamily: 'Inter_500Medium', color: 'rgba(251,246,236,0.45)', letterSpacing: 0.5 },

  // Lyrics list
  lyricsList: {
    paddingHorizontal: space[5],
    paddingTop: space[4],
    paddingBottom: SH * 0.2,
  },
  lyricLine: {
    paddingVertical: space[3],
  },
  noLyrics: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[5],
  },

  // Panels
  panelBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  panel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SH * 0.72,
    backgroundColor: '#1C1108',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 32,
  },
  panelHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(251,246,236,0.18)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[5],
    paddingVertical: space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(251,246,236,0.08)',
  },
  queueSection: {
    paddingHorizontal: space[5],
    paddingTop: space[3],
    paddingBottom: space[2],
    letterSpacing: 1,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[3],
    gap: space[3],
  },
  emptyPanel: { alignItems: 'center', justifyContent: 'center', paddingVertical: space[8] },
});
