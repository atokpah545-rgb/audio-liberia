import React, { useState } from 'react';
import { Image, View, StyleSheet, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, radii } from '../design-system/tokens';

interface CoverArtProps {
  uri?: string | null;
  size?: number;
  style?: ViewStyle;
  tiltX?: SharedValue<number>;
  tiltY?: SharedValue<number>;
  borderRadius?: number;
}

export function CoverArt({
  uri,
  size = 200,
  style,
  tiltX,
  tiltY,
  borderRadius = radii.lg,
}: CoverArtProps) {
  const [errored, setErrored] = useState(false);

  // Reset error state when URI changes so a corrected URL re-attempts
  React.useEffect(() => { setErrored(false); }, [uri]);

  const animStyle = useAnimatedStyle(() => {
    if (!tiltX || !tiltY) return {};
    return {
      transform: [
        { perspective: 800 },
        { rotateX: `${tiltX.value}deg` },
        { rotateY: `${tiltY.value}deg` },
      ],
    };
  });

  const showPlaceholder = !uri || errored;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        { width: size, height: size, borderRadius },
        animStyle,
        style,
      ]}
    >
      {showPlaceholder ? (
        <View style={[styles.placeholder, { borderRadius }]} />
      ) : (
        <Image
          source={{ uri }}
          style={[styles.image, { borderRadius }]}
          resizeMode="cover"
          accessibilityRole="image"
          accessibilityLabel="Album cover"
          onError={() => setErrored(true)}
        />
      )}
      {/* Gloss overlay for 3D feel */}
      <View
        style={[
          styles.gloss,
          { borderRadius },
        ]}
        pointerEvents="none"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  gloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
});
