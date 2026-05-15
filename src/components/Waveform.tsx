import React, { useMemo } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Canvas, Path, Skia, Line, BlurMask, vec } from '@shopify/react-native-skia';
import { colors } from '../design-system/tokens';
import { useTheme } from '../design-system/ThemeContext';

interface WaveformProps {
  peaks: number[];         // values 0..1
  progress: number;        // 0..1
  width: number;
  height?: number;
  style?: ViewStyle;
  onSeek?: (progress: number) => void;
}

export function Waveform({
  peaks,
  progress,
  width,
  height = 56,
  style,
  onSeek,
}: WaveformProps) {
  const theme = useTheme();

  const { playedPath, unplayedPath, playheadX } = useMemo(() => {
    if (peaks.length === 0) {
      return { playedPath: Skia.Path.Make(), unplayedPath: Skia.Path.Make(), playheadX: 0 };
    }

    const barW = (width / peaks.length) * 0.6;
    const gap = (width / peaks.length) * 0.4;
    const midY = height / 2;
    const pxHead = progress * width;

    const played = Skia.Path.Make();
    const unplayed = Skia.Path.Make();

    peaks.forEach((p, i) => {
      const x = i * (barW + gap);
      const barH = Math.max(3, p * (height - 8));
      const y1 = midY - barH / 2;
      const r = barW / 2;
      const path = x + barW <= pxHead ? played : unplayed;
      path.addRRect({
        rect: { x, y: y1, width: barW, height: barH },
        rx: r, ry: r,
      });
    });

    return { playedPath: played, unplayedPath: unplayed, playheadX: pxHead };
  }, [peaks, progress, width, height]);

  return (
    <View
      style={[{ width, height }, style]}
      onTouchEnd={(e) => {
        const x = e.nativeEvent.locationX;
        onSeek?.(Math.min(1, Math.max(0, x / width)));
      }}
      accessibilityRole="adjustable"
      accessibilityLabel="Waveform scrubber"
    >
      <Canvas style={{ width, height }}>
        {/* Unplayed bars */}
        <Path path={unplayedPath} color={`${theme.text}47`} />

        {/* Played bars in terra */}
        <Path path={playedPath} color={colors.terra} />

        {/* Playhead glow line */}
        <Line
          p1={vec(playheadX, 0)}
          p2={vec(playheadX, height)}
          color={colors.terra}
          strokeWidth={2}
        >
          <BlurMask blur={4} style="normal" />
        </Line>
      </Canvas>
    </View>
  );
}
