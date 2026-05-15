import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '../design-system/ThemeContext';
import { Text } from '../design-system/Text';
import type { ChartPoint } from '../features/analytics/useAnalytics';

interface Props {
  data: ChartPoint[];
  height?: number;
}

export function PlaysChart({ data, height = 96 }: Props) {
  const theme = useTheme();
  const BAR_H = height - 20; // reserve 20px for labels

  const max = Math.max(...data.map((d) => d.count), 1);
  const totalPlays = data.reduce((s, d) => s + d.count, 0);

  return (
    <View>
      {/* Y-axis hint */}
      <View style={styles.yHint}>
        <Text variant="label" color={theme.textMuted}>{max}</Text>
        <Text variant="label" color={theme.textMuted}>0</Text>
      </View>

      {/* Bars */}
      <View style={[styles.barsRow, { height }]}>
        {data.map((d, i) => (
          <AnimBar
            key={d.date}
            point={d}
            max={max}
            barH={BAR_H}
            index={i}
            accent={theme.accent}
            border={theme.border}
            textMuted={theme.textMuted}
          />
        ))}
      </View>

      {/* Total */}
      <Text variant="caption" color={theme.textMuted} style={{ marginTop: 4, textAlign: 'right' }}>
        {totalPlays.toLocaleString()} plays total
      </Text>
    </View>
  );
}

function AnimBar({
  point, max, barH, index, accent, border, textMuted,
}: {
  point: ChartPoint; max: number; barH: number;
  index: number; accent: string; border: string; textMuted: string;
}) {
  const targetH = point.count > 0 ? Math.max((point.count / max) * barH, 3) : 2;
  const animH = useSharedValue(0);

  useEffect(() => {
    animH.value = withDelay(
      index * 40,
      withTiming(targetH, { duration: 500, easing: Easing.out(Easing.cubic) })
    );
  }, [targetH]);

  const barStyle = useAnimatedStyle(() => ({ height: animH.value }));

  return (
    <View style={styles.barWrap}>
      <View style={[styles.barTrack, { height: barH, backgroundColor: border }]}>
        <Animated.View
          style={[
            styles.bar,
            { backgroundColor: point.count > 0 ? accent : border },
            barStyle,
          ]}
        />
      </View>
      <Text
        variant="label"
        color={textMuted}
        style={styles.barLabel}
        numberOfLines={1}
      >
        {point.label.slice(0, 1)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  yHint: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 20,
    justifyContent: 'space-between',
    width: 28,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingLeft: 32,
  },
  barWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  barTrack: {
    width: '100%',
    borderRadius: 3,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    borderRadius: 3,
  },
  barLabel: {
    fontSize: 9,
  },
});
