import React, { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { colors } from '../design-system/tokens';

interface VinylProps {
  coverUri?: string | null;
  isPlaying: boolean;
  size?: number;
}

export function Vinyl({ coverUri, isPlaying, size = 280 }: VinylProps) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (isPlaying) {
      rotation.value = withRepeat(
        withTiming(rotation.value + 360, {
          duration: 8000,
          easing: Easing.linear,
        }),
        -1,
        false
      );
    } else {
      cancelAnimation(rotation);
    }
  }, [isPlaying]);

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const coverSize = size * 0.42;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Vinyl disc */}
      <Animated.View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }, spinStyle]}>
        {/* Grooves */}
        {[0.82, 0.72, 0.62, 0.52].map((ratio, i) => (
          <View
            key={i}
            style={[
              styles.groove,
              {
                width: size * ratio,
                height: size * ratio,
                borderRadius: (size * ratio) / 2,
                top: (size - size * ratio) / 2,
                left: (size - size * ratio) / 2,
              },
            ]}
          />
        ))}

        {/* Center label with cover */}
        <View
          style={[
            styles.label,
            {
              width: coverSize,
              height: coverSize,
              borderRadius: coverSize / 2,
              top: (size - coverSize) / 2,
              left: (size - coverSize) / 2,
            },
          ]}
        >
          {coverUri ? (
            <Image
              source={{ uri: coverUri }}
              style={[styles.labelImage, { borderRadius: coverSize / 2 }]}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.labelPlaceholder, { borderRadius: coverSize / 2 }]} />
          )}
        </View>

        {/* Spindle hole */}
        <View style={styles.spindle} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    backgroundColor: '#1A1108',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  groove: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  label: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: colors.terra,
  },
  labelImage: {
    width: '100%',
    height: '100%',
  },
  labelPlaceholder: {
    flex: 1,
    backgroundColor: colors.terra,
  },
  spindle: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
});
