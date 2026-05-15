import React, { useEffect } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import { Text } from '../../src/design-system/Text';
import { colors, space, radii } from '../../src/design-system/tokens';

const { width: SW, height: SH } = Dimensions.get('window');

// ─── Ambient background orb ──────────────────────────────────────────
function Orb({
  size,
  color,
  top,
  left,
  delay = 0,
}: {
  size: number;
  color: string;
  top: number;
  left: number;
  delay?: number;
}) {
  const translateY = useSharedValue(0);
  useEffect(() => {
    translateY.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(-18, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
          withTiming(18, { duration: 2800, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      )
    );
  }, []);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          top,
          left,
          opacity: 0.25,
        },
        style,
      ]}
      pointerEvents="none"
    />
  );
}

// ─── Stacked 3-D album covers ─────────────────────────────────────────
function StackedCovers() {
  const covers = [
    { color: '#2D5444', rotate: '-14deg', tx: -52, tz: 1 }, // forest green (back-left)
    { color: '#C44C28', rotate: '0deg',   tx: 0,   tz: 3 }, // terra (front center — vinyl disc feel)
    { color: '#D63D6E', rotate: '12deg',  tx: 52,  tz: 2 }, // hibiscus (back-right)
  ];

  return (
    <View style={styles.coversContainer}>
      {covers.map((c, i) => (
        <View
          key={i}
          style={[
            styles.cover,
            {
              backgroundColor: c.color,
              transform: [{ rotate: c.rotate }, { translateX: c.tx }],
              zIndex: c.tz,
              shadowColor: '#000',
              shadowOpacity: 0.35,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 8 },
              elevation: c.tz * 3,
            },
          ]}
        >
          {/* Gloss overlay */}
          <View style={styles.coverGloss} />

          {/* Center vinyl ring on front cover */}
          {i === 1 && (
            <View style={styles.vinylRingWrap}>
              <View style={styles.vinylRingOuter}>
                <View style={styles.vinylRingInner}>
                  <View style={styles.vinylSpindle} />
                </View>
              </View>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────
export default function OnboardingScreen() {
  const router = useRouter();

  // Fade-in + slide-up entrance
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(32);
  useEffect(() => {
    opacity.value = withDelay(200, withTiming(1, { duration: 600 }));
    translateY.value = withDelay(200, withTiming(0, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, []);
  const contentStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <View style={styles.root}>
      {/* Ambient orbs */}
      <Orb size={280} color={colors.terraDeep} top={-60}  left={-80}  delay={0}    />
      <Orb size={200} color={colors.hibiscus}  top={SH * 0.3} left={SW * 0.6} delay={800}  />
      <Orb size={160} color={colors.goldDeep}  top={SH * 0.6} left={-40} delay={1400} />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {/* Logo row */}
        <View style={styles.logoRow}>
          <View style={styles.logoMark}>
            <Text variant="title" color={colors.terra} style={{ lineHeight: 28 }}>A</Text>
          </View>
          <View style={styles.logoText}>
            <Text variant="bodyMed" color="rgba(251,246,236,0.95)" style={{ letterSpacing: 1.5 }}>
              AUDIO LIBERIA
            </Text>
            <Text variant="label" color="rgba(251,246,236,0.45)" style={{ letterSpacing: 2.5, marginTop: 1 }}>
              SOUND OF THE CONTINENT
            </Text>
          </View>
        </View>

        {/* 3-D stacked covers hero */}
        <View style={styles.heroArea}>
          <StackedCovers />
        </View>

        {/* Copy + CTAs */}
        <Animated.View style={[styles.bottom, contentStyle]}>
          <Text variant="display" color={colors.paper} style={styles.headline}>
            The music of{' '}
            <Text variant="display" color={colors.gold}>home,</Text>
          </Text>
          <Text variant="display" color={colors.paper} style={[styles.headline, { marginTop: -6 }]}>
            in your pocket.
          </Text>

          <Text variant="body" color="rgba(251,246,236,0.72)" style={styles.sub}>
            Stream Hipco, Gbema, Afrobeats and the sounds of West Africa.
            Upload your own. Pay with mobile money.
          </Text>

          {/* Primary CTA */}
          <Pressable
            style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] }]}
            onPress={() => router.push('/(auth)/sign-in')}
            accessibilityRole="button"
            accessibilityLabel="Get started — it's free"
          >
            <Text variant="bodyMed" color={colors.ink} style={{ letterSpacing: 0.2 }}>
              Get started · It's free
            </Text>
          </Pressable>

          {/* Secondary CTA */}
          <Pressable
            style={({ pressed }) => [styles.btnGhost, pressed && { opacity: 0.7 }]}
            onPress={() => router.push('/(auth)/sign-in')}
            accessibilityRole="button"
            accessibilityLabel="I already have an account"
          >
            <Text variant="bodyMed" color="rgba(251,246,236,0.85)">
              I already have an account
            </Text>
          </Pressable>

          <Text variant="label" color="rgba(251,246,236,0.28)" center style={styles.footer}>
            MADE IN MONROVIA · FOR ALL OF AFRICA
          </Text>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const COVER_SIZE = 148;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.terra,
  },
  safe: { flex: 1 },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[5],
    paddingTop: space[2],
    gap: space[3],
  },
  logoMark: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { gap: 1 },

  heroArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coversContainer: {
    width: SW * 0.8,
    height: COVER_SIZE + 32,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  cover: {
    position: 'absolute',
    width: COVER_SIZE,
    height: COVER_SIZE,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  coverGloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '48%',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  vinylRingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylRingOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  vinylRingInner: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(232,181,71,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylSpindle: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.terra,
  },

  bottom: {
    paddingHorizontal: space[5],
    paddingBottom: Platform.OS === 'ios' ? space[2] : space[4],
  },
  headline: {
    marginBottom: 2,
  },
  sub: {
    marginTop: space[3],
    marginBottom: space[5],
    lineHeight: 22,
  },
  btnPrimary: {
    backgroundColor: colors.gold,
    borderRadius: radii.pill,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: space[3],
  },
  btnGhost: {
    borderRadius: radii.pill,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.3)',
    marginBottom: space[5],
  },
  footer: {
    letterSpacing: 2,
  },
});
