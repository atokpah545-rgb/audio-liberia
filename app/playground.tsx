/**
 * Design-system playground — M1 visual baseline.
 * Open via: router.push('/playground')  or navigate directly.
 * Every primitive is shown here for sign-off before feature screens are built.
 */
import React, { useState } from 'react';
import { ScrollView, View, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useTheme } from '../src/design-system/ThemeContext';
import { useThemeStore } from '../src/stores/theme';
import { Text } from '../src/design-system/Text';
import { Button } from '../src/design-system/Button';
import { Chip } from '../src/design-system/Chip';
import { CoverArt } from '../src/components/CoverArt';
import { Vinyl } from '../src/components/Vinyl';
import { Waveform } from '../src/components/Waveform';
import { Skeleton } from '../src/components/Skeleton';
import { space, radii, colors, themes, type ThemeName } from '../src/design-system/tokens';

// Mock waveform peaks
const PEAKS = Array.from({ length: 80 }, (_, i) =>
  0.2 + 0.6 * Math.abs(Math.sin(i * 0.31 + 0.4))
);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="label" color={theme.accent} style={{ marginBottom: space[3] }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

export default function Playground() {
  const theme = useTheme();
  const setTheme = useThemeStore((s) => s.setTheme);
  const themeName = useThemeStore((s) => s.themeName);
  const router = useRouter();

  const [chipSelected, setChipSelected] = useState('Hipco');
  const [vinylPlaying, setVinylPlaying] = useState(false);
  const [waveProgress, setWaveProgress] = useState(0.38);
  const [loading, setLoading] = useState(false);

  const THEME_NAMES: ThemeName[] = ['warm', 'night', 'savanna', 'ocean'];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backBtn, { backgroundColor: theme.surface }]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Text variant="bodyMed">← Back</Text>
          </Pressable>
          <Text variant="headline" style={{ marginTop: space[4] }}>Design System</Text>
          <Text variant="caption" color={theme.textMuted}>
            Audio Liberia · M1 Visual Baseline
          </Text>
        </View>

        <Divider />

        {/* ── THEMES ── */}
        <Section title="THEMES">
          <View style={styles.row}>
            {THEME_NAMES.map((t) => (
              <Pressable
                key={t}
                onPress={() => setTheme(t)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: themes[t].accent,
                    borderWidth: themeName === t ? 3 : 0,
                    borderColor: theme.text,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${t} theme`}
              >
                <Text variant="captionMed" color="#fff">{t}</Text>
              </Pressable>
            ))}
          </View>
        </Section>

        <Divider />

        {/* ── TYPOGRAPHY ── */}
        <Section title="TYPOGRAPHY">
          <Text variant="display">Display / 38</Text>
          <Text variant="headline">Headline / 24</Text>
          <Text variant="title">Title / 20</Text>
          <Text variant="subtitle">Subtitle / 17 Medium</Text>
          <Text variant="body">Body / 15 Regular — The sound of West Africa</Text>
          <Text variant="bodyMed">Body Medium / 15</Text>
          <Text variant="caption" color={theme.textMuted}>Caption / 13 — Supporting text</Text>
          <Text variant="captionMed">Caption Medium / 13</Text>
          <Text variant="label" color={theme.accent}>LABEL / 11 · UPPERCASE</Text>
          <Text variant="mono">JetBrains 500 — 0x4C2800</Text>
        </Section>

        <Divider />

        {/* ── COLOR PALETTE ── */}
        <Section title="COLOR PALETTE">
          <View style={styles.paletteGrid}>
            {Object.entries(colors).filter(([k]) => !['white', 'black', 'transparent'].includes(k)).map(([name, hex]) => (
              <View key={name} style={styles.swatch}>
                <View style={[styles.swatchColor, { backgroundColor: hex }]} />
                <Text variant="label" color={theme.textMuted}>{name}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Divider />

        {/* ── BUTTONS ── */}
        <Section title="BUTTONS">
          <View style={styles.col}>
            <Button label="Primary Button" onPress={() => {}} />
            <Button label="Secondary Button" variant="secondary" onPress={() => {}} />
            <Button label="Ghost Button" variant="ghost" onPress={() => {}} />
            <Button label="Danger" variant="danger" onPress={() => {}} />
            <Button
              label={loading ? 'Loading…' : 'Loading State'}
              loading={loading}
              onPress={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 2000);
              }}
            />
            <Button label="Small" size="sm" onPress={() => {}} />
            <Button label="Large Full-width" size="lg" fullWidth onPress={() => {}} />
            <Button label="Disabled" disabled onPress={() => {}} />
          </View>
        </Section>

        <Divider />

        {/* ── CHIPS ── */}
        <Section title="CHIPS">
          <View style={styles.row}>
            {['Hipco', 'Gbema', 'Afrobeats', 'Gospel', 'R&B'].map((g) => (
              <Chip
                key={g}
                label={g}
                selected={chipSelected === g}
                onPress={() => setChipSelected(g)}
              />
            ))}
          </View>
        </Section>

        <Divider />

        {/* ── COVER ART ── */}
        <Section title="COVER ART">
          <View style={styles.row}>
            <CoverArt size={120} />
            <CoverArt size={80} />
            <CoverArt size={56} />
            <CoverArt size={44} />
          </View>
        </Section>

        <Divider />

        {/* ── VINYL ── */}
        <Section title="VINYL (tap to toggle)">
          <Pressable
            onPress={() => setVinylPlaying((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={vinylPlaying ? 'Pause vinyl' : 'Spin vinyl'}
          >
            <Vinyl isPlaying={vinylPlaying} size={220} />
            <Text variant="caption" color={theme.textMuted} center style={{ marginTop: space[3] }}>
              {vinylPlaying ? 'Spinning…' : 'Tap to spin'}
            </Text>
          </Pressable>
        </Section>

        <Divider />

        {/* ── WAVEFORM ── */}
        <Section title="WAVEFORM (drag to scrub)">
          <Waveform
            peaks={PEAKS}
            progress={waveProgress}
            width={320}
            height={64}
            onSeek={setWaveProgress}
          />
          <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[2] }}>
            Progress: {Math.round(waveProgress * 100)}%
          </Text>
        </Section>

        <Divider />

        {/* ── SKELETON ── */}
        <Section title="SKELETON SHIMMER">
          <View style={{ gap: space[3] }}>
            <Skeleton height={20} width="80%" />
            <Skeleton height={14} width="60%" />
            <View style={styles.row}>
              <Skeleton width={56} height={56} borderRadius={8} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton height={14} width="70%" />
                <Skeleton height={11} width="45%" />
              </View>
            </View>
            <Skeleton height={120} borderRadius={radii.lg} />
          </View>
        </Section>

        <Divider />

        {/* ── THEME TOKENS ── */}
        <Section title="CURRENT THEME TOKENS">
          {(Object.entries(theme) as [string, string][])
            .filter(([k]) => k !== 'name')
            .map(([k, v]) => (
              <View key={k} style={[styles.tokenRow]}>
                <View style={[styles.tokenSwatch, { backgroundColor: v }]} />
                <Text variant="mono" style={{ flex: 1 }}>{k}</Text>
                <Text variant="mono" color={theme.textMuted}>{v}</Text>
              </View>
            ))}
        </Section>

        <View style={{ height: space[8] }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[4] },
  header: { marginBottom: space[4] },
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
  },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space[5] },
  section: { marginBottom: space[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  col: { gap: space[3] },
  themeChip: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.pill,
  },
  paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  swatch: { alignItems: 'center', gap: 4 },
  swatchColor: { width: 48, height: 48, borderRadius: 8 },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 6,
  },
  tokenSwatch: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.1)',
  },
});
