import React from 'react';
import { StyleSheet, View, Image } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useNowPlaying, usePlayerStore } from '../stores/player';
import { audioService } from '../lib/audio';
import { useTheme } from '../design-system/ThemeContext';
import { Text } from '../design-system/Text';
import { space, radii, colors } from '../design-system/tokens';

export function MiniPlayer() {
  const theme      = useTheme();
  const router     = useRouter();
  const track      = useNowPlaying();
  const isPlaying  = usePlayerStore((s) => s.isPlaying);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const clearQueue = usePlayerStore((s) => s.clearQueue);

  const translateX = useSharedValue(0);
  const opacity    = useSharedValue(1);

  const progress = durationMs > 0 ? positionMs / durationMs : 0;

  function navigateToPlayer() {
    if (track?.id) router.push(`/player/${track.id}`);
  }

  function dismiss() {
    audioService.pause();
    clearQueue();
    translateX.value = 0;
    opacity.value    = 1;
  }

  function togglePlay() {
    audioService.togglePlay();
  }

  // Swipe gesture — activates only on clear horizontal swipe, not taps
  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-8, 8])
    .onUpdate((e) => {
      translateX.value = e.translationX;
      opacity.value = Math.max(0, 1 - Math.abs(e.translationX) / 180);
    })
    .onEnd((e) => {
      const movedEnough = Math.abs(e.translationX) > 80 || Math.abs(e.velocityX) > 500;
      if (movedEnough) {
        const dir = e.translationX > 0 ? 1 : -1;
        translateX.value = withTiming(dir * 500, { duration: 220 });
        opacity.value    = withTiming(0, { duration: 180 }, () => {
          runOnJS(dismiss)();
        });
      } else {
        translateX.value = withSpring(0, { damping: 20, stiffness: 280 });
        opacity.value    = withSpring(1);
      }
    });

  // Tap gesture — opens Now Playing screen
  const tap = Gesture.Tap()
    .maxDuration(500)
    .onEnd(() => { runOnJS(navigateToPlayer)(); });

  // Race: tap wins for quick touches, pan activates on clear swipe
  const composed = Gesture.Race(tap, pan);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  if (!track) return null;

  return (
    <GestureDetector gesture={composed}>
      <Animated.View style={[styles.container, { backgroundColor: theme.surface }, animStyle]}>
        {/* Progress bar */}
        <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
          <View style={[styles.progressFill, { backgroundColor: theme.accent, width: `${progress * 100}%` }]} />
        </View>

        <View style={styles.inner}>
          {/* Cover */}
          <View style={styles.cover}>
            {track.coverUrl ? (
              <Image source={{ uri: track.coverUrl }} style={styles.coverImg} resizeMode="cover" />
            ) : (
              <View style={[styles.coverImg, { backgroundColor: colors.sand }]} />
            )}
          </View>

          {/* Track info */}
          <View style={styles.info}>
            <Text variant="bodyMed" numberOfLines={1}>{track.title}</Text>
            <Text variant="caption" color={theme.textMuted} numberOfLines={1}>{track.artistName}</Text>
          </View>

          {/* Play / Pause — isolated so it doesn't also trigger navigation */}
          <GestureDetector gesture={Gesture.Tap().onEnd(() => { runOnJS(togglePlay)(); })}>
            <Animated.View style={[styles.playBtn, { backgroundColor: theme.accent }]}>
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={18}
                color={colors.white}
                style={isPlaying ? undefined : { marginLeft: 2 }}
              />
            </Animated.View>
          </GestureDetector>
        </View>

        {/* Swipe hint */}
        <View style={styles.swipeHint} pointerEvents="none">
          <Text style={styles.swipeHintText}>← swipe to dismiss →</Text>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: space[4],
    marginBottom: space[2],
    borderRadius: radii.lg,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.13,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  progressTrack: { height: 2 },
  progressFill:  { height: 2 },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    gap: space[3],
  },
  cover:   { width: 44, height: 44, borderRadius: radii.md, overflow: 'hidden' },
  coverImg: { width: 44, height: 44 },
  info: { flex: 1 },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeHint: { alignItems: 'center', paddingBottom: 5 },
  swipeHintText: {
    fontSize: 9,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(0,0,0,0.2)',
    letterSpacing: 0.8,
  },
});
