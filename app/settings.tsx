import React, { useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  Linking,
  ActivityIndicator,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../src/design-system/ThemeContext';
import { useThemeStore } from '../src/stores/theme';
import { Text } from '../src/design-system/Text';
import { space, radii, colors, themes, type ThemeName } from '../src/design-system/tokens';
import { useAuth } from '../src/hooks/useAuth';
import { supabase } from '../src/lib/supabase';

const DELETE_CONFIRM_WORD = 'DELETE';

const THEME_OPTIONS: { name: ThemeName; label: string; emoji: string }[] = [
  { name: 'warm',    label: 'Warm',    emoji: '☀️' },
  { name: 'night',   label: 'Night',   emoji: '🌙' },
  { name: 'savanna', label: 'Savanna', emoji: '🌾' },
  { name: 'ocean',   label: 'Ocean',   emoji: '🌊' },
];

// ── Animated theme card ────────────────────────────────────────────────
function ThemeCard({
  option, active, onPress,
}: { option: typeof THEME_OPTIONS[0]; active: boolean; onPress: () => void }) {
  const t = themes[option.name];
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const AnimPress = Animated.createAnimatedComponent(Pressable);

  return (
    <AnimPress
      style={[styles.themeCard, { borderColor: active ? t.accent : 'transparent' }, animStyle]}
      onPressIn={() => { scale.value = withSpring(0.95); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${option.label} theme`}
    >
      {/* Mini preview */}
      <View style={[styles.themePreview, { backgroundColor: t.bg }]}>
        <View style={[styles.previewBar, { backgroundColor: t.accent, width: '60%' }]} />
        <View style={[styles.previewBar, { backgroundColor: t.surface, width: '90%' }]} />
        <View style={[styles.previewBar, { backgroundColor: t.surface, width: '75%' }]} />
        <View style={[styles.previewDot, { backgroundColor: t.accent }]} />
      </View>

      {/* Label row */}
      <View style={styles.themeLabel}>
        <Text style={{ fontSize: 18 }}>{option.emoji}</Text>
        <Text variant="captionMed" color={active ? t.accent : '#666'}>
          {option.label}
        </Text>
        {active && (
          <View style={[styles.activeDot, { backgroundColor: t.accent }]} />
        )}
      </View>
    </AnimPress>
  );
}

// ── Settings row ───────────────────────────────────────────────────────
function SettingsRow({
  icon, label, value, onPress, destructive = false,
}: { icon: string; label: string; value?: string; onPress?: () => void; destructive?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      style={[styles.settingsRow, { borderBottomColor: theme.border }]}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : 'none'}
    >
      <Text style={{ fontSize: 18, width: 28 }}>{icon}</Text>
      <Text
        variant="bodyMed"
        color={destructive ? '#C0392B' : theme.text}
        style={{ flex: 1 }}
      >
        {label}
      </Text>
      {value && <Text variant="caption" color={theme.textMuted}>{value}</Text>}
      {onPress && <Text style={{ fontSize: 16, color: theme.textMuted, marginLeft: 4 }}>›</Text>}
    </Pressable>
  );
}

// ── Delete account confirmation modal ─────────────────────────────────
function DeleteAccountModal({
  visible,
  onCancel,
  onConfirm,
  isDeleting,
}: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
}) {
  const theme = useTheme();
  const [typed, setTyped] = useState('');
  const matches = typed.trim().toUpperCase() === DELETE_CONFIRM_WORD;

  function handleCancel() {
    setTyped('');
    onCancel();
  }

  function handleConfirm() {
    if (!matches) return;
    setTyped('');
    onConfirm();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={dStyles.overlay}
      >
        <View style={[dStyles.box, { backgroundColor: theme.surface }]}>
          {/* Warning icon */}
          <View style={dStyles.iconWrap}>
            <Text style={{ fontSize: 40 }}>⚠️</Text>
          </View>

          <Text variant="subtitle" style={{ textAlign: 'center', marginBottom: space[2] }}>
            Delete Account
          </Text>
          <Text variant="body" color={theme.textMuted} style={{ textAlign: 'center', lineHeight: 22, marginBottom: space[5] }}>
            This will permanently delete your account, all your music, playlists, earnings, and play history.{'\n\n'}
            <Text variant="bodyMed" color="#C0392B">This action cannot be undone.</Text>
          </Text>

          <Text variant="captionMed" color={theme.textMuted} style={{ marginBottom: space[2] }}>
            Type DELETE to confirm
          </Text>
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder="DELETE"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[
              dStyles.input,
              {
                color: theme.text,
                backgroundColor: theme.bg,
                borderColor: matches ? '#C0392B' : theme.border,
              },
            ]}
          />

          <View style={dStyles.btnRow}>
            <Pressable
              onPress={handleCancel}
              style={[dStyles.cancelBtn, { borderColor: theme.border }]}
              disabled={isDeleting}
            >
              <Text variant="bodyMed" color={theme.textMuted}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={!matches || isDeleting}
              style={[
                dStyles.deleteBtn,
                { opacity: matches && !isDeleting ? 1 : 0.4 },
              ]}
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text variant="bodyMed" color={colors.white}>Delete Forever</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Main ───────────────────────────────────────────────────────────────
const QUALITY_OPTIONS = ['Low', 'Normal', 'High'] as const;
type Quality = typeof QUALITY_OPTIONS[number];

const COUNTRIES = ['Liberia', 'Sierra Leone', 'Ghana', 'Nigeria', "Côte d'Ivoire", 'Other'];

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { themeName, setTheme } = useThemeStore();

  const [streamingQuality, setStreamingQuality] = useState<Quality>('High');
  const [downloadQuality, setDownloadQuality] = useState<Quality>('High');
  const [country, setCountry] = useState('Liberia');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace('/');
  }

  function promptDeleteAccount() {
    Alert.alert(
      'Delete Account',
      'Your account, music, playlists, earnings, and all data will be permanently deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => setShowDeleteModal(true),
        },
      ]
    );
  }

  async function handleDeleteAccount() {
    setIsDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
      // Auth session is gone — sign out locally and go to root
      await supabase.auth.signOut();
      router.replace('/');
    } catch (e: any) {
      setIsDeleting(false);
      setShowDeleteModal(false);
      Alert.alert(
        'Delete failed',
        e?.message ?? 'Could not delete your account. Please contact support@audioliberia.com.',
        [{ text: 'OK' }]
      );
    }
  }

  function pickQuality(type: 'streaming' | 'download') {
    const current = type === 'streaming' ? streamingQuality : downloadQuality;
    Alert.alert(
      type === 'streaming' ? 'Streaming Quality' : 'Download Quality',
      'Higher quality uses more data.',
      [
        ...QUALITY_OPTIONS.map((q) => ({
          text: q === current ? `${q} ✓` : q,
          onPress: () => type === 'streaming' ? setStreamingQuality(q) : setDownloadQuality(q),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]
    );
  }

  function pickCountry() {
    Alert.alert(
      'Select Country',
      undefined,
      [
        ...COUNTRIES.map((c) => ({
          text: c === country ? `${c} ✓` : c,
          onPress: () => setCountry(c),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]
    );
  }

  function openPrivacyPolicy() {
    Alert.alert(
      'Privacy Policy',
      'Audio Liberia collects only the information needed to operate the service (account details, play history). We never sell your data. For questions contact: support@audioliberia.com',
      [{ text: 'OK' }]
    );
  }

  function openTerms() {
    Alert.alert(
      'Terms of Service',
      'By using Audio Liberia you agree to use the app lawfully and respect artists\' rights. Artists retain ownership of their music. For questions contact: support@audioliberia.com',
      [{ text: 'OK' }]
    );
  }

  function sendFeedback() {
    Linking.openURL('mailto:support@audioliberia.com?subject=Feedback%20-%20Audio%20Liberia').catch(() =>
      Alert.alert('Send feedback to', 'support@audioliberia.com')
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Close settings"
        >
          <Text style={{ fontSize: 22, color: theme.textMuted }}>✕</Text>
        </Pressable>
        <Text variant="headline">Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Theme */}
        <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}>APPEARANCE</Text>
        <View style={styles.themeGrid}>
          {THEME_OPTIONS.map((opt) => (
            <ThemeCard
              key={opt.name}
              option={opt}
              active={themeName === opt.name}
              onPress={() => setTheme(opt.name)}
            />
          ))}
        </View>

        {/* Account */}
        <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingsRow
            icon="👤"
            label={user?.email ?? user?.phone ?? 'Not signed in'}
            value={user ? 'Signed in' : undefined}
          />
          <SettingsRow
            icon="🔔"
            label="Notifications"
            onPress={() => Alert.alert('Notifications', 'Push notifications are coming in a future update.')}
          />
          <SettingsRow icon="🌍" label="Country" value={country} onPress={pickCountry} />
        </View>

        {/* Audio */}
        <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}>AUDIO</Text>
        <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingsRow
            icon="📶"
            label="Streaming quality"
            value={streamingQuality}
            onPress={() => pickQuality('streaming')}
          />
          <SettingsRow
            icon="⬇"
            label="Download quality"
            value={downloadQuality}
            onPress={() => pickQuality('download')}
          />
          <SettingsRow
            icon="🔊"
            label="Equalizer"
            onPress={() => Alert.alert('Equalizer', 'Equalizer controls are coming in a future update.')}
          />
        </View>

        {/* About */}
        <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}>ABOUT</Text>
        <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SettingsRow icon="ℹ️" label="Version" value="1.0.0" />
          <SettingsRow icon="📄" label="Privacy Policy" onPress={openPrivacyPolicy} />
          <SettingsRow icon="📋" label="Terms of Service" onPress={openTerms} />
          <SettingsRow icon="💬" label="Send feedback" onPress={sendFeedback} />
        </View>

        {/* Sign out + Danger Zone */}
        {user && (
          <>
            <Text variant="label" color={theme.textMuted} style={styles.sectionLabel}> </Text>
            <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <SettingsRow icon="🚪" label="Sign out" onPress={signOut} destructive />
            </View>

            {/* Danger zone */}
            <Text variant="label" color="#C0392B" style={[styles.sectionLabel, { letterSpacing: 1 }]}>
              DANGER ZONE
            </Text>
            <View style={[styles.section, { backgroundColor: theme.surface, borderColor: '#C0392B44' }]}>
              <Pressable
                style={({ pressed }) => [
                  styles.settingsRow,
                  { borderBottomColor: 'transparent', opacity: pressed ? 0.7 : 1 },
                ]}
                onPress={promptDeleteAccount}
                accessibilityRole="button"
                accessibilityLabel="Delete account"
              >
                <Text style={{ fontSize: 18, width: 28 }}>🗑️</Text>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMed" color="#C0392B">Delete Account</Text>
                  <Text variant="caption" color={theme.textMuted}>
                    Permanently removes your account and all data
                  </Text>
                </View>
                <Text style={{ fontSize: 16, color: '#C0392B', marginLeft: 4 }}>›</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* Footer */}
        <Text
          variant="label"
          color={theme.textMuted}
          style={{ textAlign: 'center', marginTop: space[6], marginBottom: space[4] }}
        >
          Audio Liberia · Made in Monrovia for all of Africa
        </Text>

        <View style={{ height: space[6] }} />
      </ScrollView>

      {/* Delete confirmation modal */}
      <DeleteAccountModal
        visible={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteAccount}
        isDeleting={isDeleting}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },

  content: { paddingBottom: space[8] },
  sectionLabel: {
    paddingHorizontal: space[4],
    marginTop: space[5],
    marginBottom: space[3],
    letterSpacing: 1,
  },

  // Theme grid
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
    paddingHorizontal: space[4],
  },
  themeCard: {
    width: '47%',
    borderRadius: radii.lg,
    borderWidth: 2,
    overflow: 'hidden',
  },
  themePreview: {
    height: 80,
    padding: space[3],
    gap: 6,
    justifyContent: 'center',
  },
  previewBar: { height: 6, borderRadius: 3 },
  previewDot: { width: 20, height: 20, borderRadius: 10, marginTop: 2 },
  themeLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    padding: space[3],
  },
  activeDot: { width: 6, height: 6, borderRadius: 3, marginLeft: 'auto' },

  // Settings rows
  section: {
    marginHorizontal: space[4],
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

// ── Delete modal styles ────────────────────────────────────────────────
const dStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[5],
  },
  box: {
    width: '100%',
    borderRadius: radii.xl,
    padding: space[5],
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: space[4],
  },
  input: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: radii.lg,
    paddingHorizontal: space[4],
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 3,
    marginBottom: space[5],
  },
  btnRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: '#C0392B',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
