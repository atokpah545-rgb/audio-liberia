import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Animated as RNAnimated,
  Dimensions,
  Image,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Button } from '../../src/design-system/Button';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { PlaysChart } from '../../src/components/PlaysChart';
import { space, radii, colors } from '../../src/design-system/tokens';
import { useAuth } from '../../src/hooks/useAuth';
import {
  useMyArtist, useCreateArtist, useUpdateArtist,
  useMyTracks, useUpdateTrack, useDeleteTrack,
  type MyTrack,
} from '../../src/features/catalog/useCatalog';
import { supabase } from '../../src/lib/supabase';
import { queryClient } from '../../src/lib/queryClient';
import {
  useArtistStats,
  usePlaysChart,
  useTopTracks,
  useListenerGeo,
  useEarnings,
  useWithdrawals,
  fmtLRD,
  type WithdrawalRow,
} from '../../src/features/analytics/useAnalytics';

const { height: SH } = Dimensions.get('window');

const SETUP_GENRES = [
  'Hipco', 'Gbema', 'Afrobeats', 'Gospel', 'R&B',
  'Reggae', 'Jazz', 'Traditional', 'Afropop', 'Dancehall',
];

const COUNTRY_FLAGS: Record<string, string> = {
  LR: '🇱🇷', SL: '🇸🇱', GH: '🇬🇭', NG: '🇳🇬', CI: '🇨🇮',
  US: '🇺🇸', GB: '🇬🇧', SN: '🇸🇳', ML: '🇲🇱', GN: '🇬🇳',
};

function countryName(code: string) {
  const names: Record<string, string> = {
    LR: 'Liberia', SL: 'Sierra Leone', GH: 'Ghana', NG: 'Nigeria',
    CI: "Côte d'Ivoire", US: 'United States', GB: 'United Kingdom',
    SN: 'Senegal', ML: 'Mali', GN: 'Guinea',
  };
  return names[code] ?? code;
}

function fmtPlays(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function methodLabel(m: string | null) {
  if (m === 'mtn_momo') return 'MTN MoMo';
  if (m === 'orange_money') return 'Orange Money';
  if (m === 'bank') return 'Bank Transfer';
  if (m === 'paypal') return 'PayPal';
  return '—';
}

function statusColor(s: string, accent: string) {
  if (s === 'paid') return '#2D8A4E';
  if (s === 'failed') return colors.hibiscus;
  return accent;
}

// ── Stat card ──────────────────────────────────────────────────────────
function StatCard({ label, value, sub, loading }: { label: string; value: string; sub?: string; loading: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text variant="label" color={theme.textMuted} style={{ marginBottom: space[1] }}>{label}</Text>
      {loading
        ? <Skeleton height={26} width="60%" borderRadius={6} />
        : <Text variant="headline">{value}</Text>}
      {sub && !loading && (
        <Text variant="caption" color={theme.textMuted} style={{ marginTop: 2 }}>{sub}</Text>
      )}
    </View>
  );
}

// ── Withdrawal bottom sheet ────────────────────────────────────────────
const PAYMENT_METHODS: Array<{ key: string; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: 'mtn_momo',     label: 'MTN MoMo',     icon: 'phone-portrait-outline' },
  { key: 'orange_money', label: 'Orange Money',  icon: 'phone-portrait-outline' },
  { key: 'paypal',       label: 'PayPal',        icon: 'card-outline' },
  { key: 'bank',         label: 'Bank Transfer', icon: 'business-outline' },
];

function WithdrawalSheet({
  visible, onClose, unpaid,
}: { visible: boolean; onClose: () => void; unpaid: number; artistId: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const slideY = useRef(new RNAnimated.Value(SH)).current;

  useEffect(() => {
    if (visible) {
      RNAnimated.spring(slideY, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 200 }).start();
    } else {
      RNAnimated.timing(slideY, { toValue: SH, duration: 250, useNativeDriver: true }).start();
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheetContainer}>
        <RNAnimated.View
          style={[
            styles.sheet,
            { backgroundColor: theme.bg, paddingBottom: insets.bottom + space[4] },
            { transform: [{ translateY: slideY }] },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <Text variant="subtitle" style={{ marginBottom: space[1] }}>Withdraw Earnings</Text>
          <Text variant="caption" color={theme.textMuted} style={{ marginBottom: space[4] }}>
            Available balance: {fmtLRD(unpaid)}
          </Text>

          {/* Rate + minimum info box */}
          <View style={[wStyles.infoBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={wStyles.infoRow}>
              <Ionicons name="musical-note-outline" size={16} color={theme.accent} />
              <Text variant="captionMed" color={theme.text} style={{ marginLeft: space[2] }}>L$0.10 earned per stream</Text>
            </View>
            <View style={[wStyles.infoRow, { marginTop: space[2] }]}>
              <Ionicons name="wallet-outline" size={16} color={theme.accent} />
              <Text variant="captionMed" color={theme.text} style={{ marginLeft: space[2] }}>Minimum withdrawal: L$1,000.00</Text>
            </View>
          </View>

          <Text variant="label" color={theme.textMuted} style={[styles.sheetLabel, { marginTop: space[5] }]}>
            PAYMENT PLATFORMS
          </Text>

          {/* Platform tiles — all coming soon */}
          <View style={wStyles.platformGrid}>
            {PAYMENT_METHODS.map((m) => (
              <View
                key={m.key}
                style={[wStyles.platformTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <Ionicons name={m.icon} size={22} color={theme.textMuted} />
                <Text variant="captionMed" color={theme.text} style={{ marginTop: space[1], textAlign: 'center' }} numberOfLines={1}>
                  {m.label}
                </Text>
                <View style={[wStyles.comingSoonBadge, { backgroundColor: theme.accent + '20', borderColor: theme.accent + '44' }]}>
                  <Text variant="label" color={theme.accent} style={{ fontSize: 9, letterSpacing: 0.5 }}>COMING SOON</Text>
                </View>
              </View>
            ))}
          </View>

          <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[3], lineHeight: 18 }}>
            Withdrawal support is launching soon. Keep streaming — your earnings will be waiting.
          </Text>

          <Pressable
            style={[styles.withdrawBtn, { backgroundColor: theme.surface, borderColor: theme.border, marginTop: space[5], alignSelf: 'stretch', alignItems: 'center' }]}
            disabled
          >
            <Text variant="bodyMed" color={theme.textMuted}>Withdrawals Coming Soon</Text>
          </Pressable>
        </RNAnimated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Withdrawal history row ─────────────────────────────────────────────
function WithdrawalRow_({ w }: { w: WithdrawalRow }) {
  const theme = useTheme();
  const date = new Date(w.created_at).toLocaleDateString('en', { month: 'short', day: 'numeric' });
  return (
    <View style={[styles.wRow, { borderBottomColor: theme.border }]}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyMed">{methodLabel(w.method)}</Text>
        <Text variant="caption" color={theme.textMuted}>{w.destination} · {date}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text variant="bodyMed">{fmtLRD(w.amount_lrd ?? 0)}</Text>
        <Text variant="label" color={statusColor(w.status, theme.accent)} style={{ textTransform: 'uppercase' }}>{w.status}</Text>
      </View>
    </View>
  );
}

// ── Artist Profile Setup Sheet ─────────────────────────────────────────
function ArtistSetupSheet({
  visible, onClose, onCreated, profileId,
}: { visible: boolean; onClose: () => void; onCreated?: (coverUrl: string | null, stageName: string) => void; profileId: string }) {
  const insets = useSafeAreaInsets();
  const [stageName, setStageName] = useState('');
  const [bio, setBio] = useState('');
  const [genre, setGenre] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverMime, setCoverMime] = useState<string>('image/jpeg');
  const [submitting, setSubmitting] = useState(false);
  const { mutateAsync: createArtist } = useCreateArtist();

  useEffect(() => {
    if (visible) { setStageName(''); setBio(''); setGenre(''); setCoverUri(null); setCoverMime('image/jpeg'); }
  }, [visible]);

  async function pickPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo library access needed',
        'Please allow photo library access so you can add a profile photo.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      setCoverUri(asset.uri);
      setCoverMime(asset.mimeType ?? 'image/jpeg');
    }
  }

  async function handleCreate() {
    if (!stageName.trim()) return;
    setSubmitting(true);
    try {
      let coverUrl: string | null = null;

      if (coverUri) {
        const mime = coverMime === 'image/jpg' ? 'image/jpeg' : (coverMime || 'image/jpeg');
        const ext  = mime.split('/')[1] ?? 'jpeg';
        const path = `artists/${profileId}-${Date.now()}.${ext}`;

        let buf: ArrayBuffer;
        try {
          const res = await fetch(coverUri);
          buf = await res.arrayBuffer();
          if (buf.byteLength === 0) throw new Error('File read returned empty — pick the photo again.');
        } catch (fetchErr: any) {
          Alert.alert('Could not read photo', fetchErr?.message ?? 'Pick the photo again.');
          buf = new ArrayBuffer(0); // continue without photo
        }

        if (buf.byteLength > 0) {
          const { error: uploadErr } = await supabase.storage
            .from('covers')
            .upload(path, buf, { contentType: mime, upsert: true });

          if (uploadErr) {
            Alert.alert(
              'Photo upload failed',
              `Error: ${uploadErr.message}\n\nRun migration 007_storage_fix_v2.sql in Supabase SQL Editor. Profile will be created without a photo.`,
            );
          } else {
            const { data: urlData } = supabase.storage.from('covers').getPublicUrl(path);
            coverUrl = `${urlData.publicUrl}?v=${Date.now()}`;
          }
        }
      }

      await createArtist({ profileId, stageName, bio, coverUrl, genres: genre ? [genre] : [] });
      onCreated?.(coverUrl, stageName.trim());
      onClose();
      Alert.alert('Profile created!', `Welcome to Audio Liberia, ${stageName.trim()}. You can now upload your music.`);
    } catch (e: any) {
      Alert.alert('Create failed', e?.message ?? 'Could not create profile. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={setupStyles.root} edges={['bottom']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          {/* Decorative blob */}
          <View style={setupStyles.blob} />

          {/* Header — paddingTop uses the real status-bar inset so the button never overlaps the clock */}
          <View style={[setupStyles.header, { paddingTop: insets.top + space[3] }]}>
            <Pressable
              onPress={onClose}
              hitSlop={16}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={setupStyles.backBtn}
            >
              <Ionicons name="chevron-back" size={20} color={colors.paper} />
              <Text variant="bodyMed" color={colors.paper}>Back</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={setupStyles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Photo */}
            <View style={setupStyles.photoSection}>
              <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Add profile photo">
                <View style={setupStyles.avatarRing}>
                  {coverUri ? (
                    <Image source={{ uri: coverUri }} style={setupStyles.avatar} />
                  ) : (
                    <View style={setupStyles.avatarPlaceholder}>
                      <Text style={{ fontSize: 52 }}>🎤</Text>
                    </View>
                  )}
                  <View style={setupStyles.cameraBadge}>
                    <Text style={{ fontSize: 15 }}>📷</Text>
                  </View>
                </View>
              </Pressable>
              <Text variant="label" color="rgba(251,246,236,0.4)" style={{ marginTop: space[2], letterSpacing: 1.5 }}>
                {coverUri ? 'TAP TO CHANGE' : 'ADD PHOTO'}
              </Text>
            </View>

            {/* Headline */}
            <View style={setupStyles.titleBlock}>
              <Text variant="headline" color={colors.paper} style={{ marginBottom: space[2] }}>
                Create your artist profile
              </Text>
              <Text variant="body" color="rgba(251,246,236,0.55)">
                Set up your presence on Audio Liberia. Upload music, track plays, and get paid.
              </Text>
            </View>

            {/* Stage name */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>
                STAGE NAME *
              </Text>
              <TextInput
                value={stageName}
                onChangeText={setStageName}
                placeholder="Your artist name"
                placeholderTextColor="rgba(251,246,236,0.28)"
                style={setupStyles.input}
                returnKeyType="next"
                autoCorrect={false}
                autoCapitalize="words"
              />
            </View>

            {/* Bio */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>BIO</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="Tell fans about yourself and your music…"
                placeholderTextColor="rgba(251,246,236,0.28)"
                multiline
                numberOfLines={5}
                style={[setupStyles.input, setupStyles.bioInput]}
                textAlignVertical="top"
              />
            </View>

            {/* Genre */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>
                PRIMARY GENRE
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space[3] }}>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  {SETUP_GENRES.map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => setGenre(genre === g ? '' : g)}
                      style={[
                        setupStyles.genreChip,
                        genre === g && setupStyles.genreChipSelected,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: genre === g }}
                    >
                      <Text
                        variant="captionMed"
                        color={genre === g ? colors.ink : 'rgba(251,246,236,0.7)'}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>

            {/* What you get */}
            <View style={setupStyles.perksCard}>
              {[
                { icon: '🎵', text: 'Upload unlimited tracks' },
                { icon: '📊', text: 'Real-time play analytics' },
                { icon: '💰', text: 'Earn & withdraw via MoMo' },
                { icon: '🌍', text: 'Reach fans across West Africa' },
              ].map((p) => (
                <View key={p.icon} style={setupStyles.perkRow}>
                  <Text style={{ fontSize: 20, width: 28 }}>{p.icon}</Text>
                  <Text variant="body" color="rgba(251,246,236,0.75)">{p.text}</Text>
                </View>
              ))}
            </View>

            {/* CTA */}
            <View style={setupStyles.footer}>
              <Button
                label={submitting ? 'Creating profile…' : 'Create Artist Profile →'}
                onPress={handleCreate}
                loading={submitting}
                disabled={!stageName.trim() || submitting}
                fullWidth
                style={setupStyles.createBtn}
              />
              <Text
                variant="caption"
                color="rgba(251,246,236,0.3)"
                style={{ textAlign: 'center', marginTop: space[3] }}
              >
                By creating a profile you agree to our Artist Terms of Service
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ── Artist Edit Sheet ──────────────────────────────────────────────────
function ArtistEditSheet({
  visible, onClose, onSaved, artist, profileId,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (coverUrl: string | null, stageName: string) => void;
  artist: { id: string; stage_name: string; cover_url: string | null };
  profileId: string;
}) {
  const [stageName, setStageName] = useState(artist.stage_name);
  const [bio, setBio] = useState('');
  const [genre, setGenre] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverMime, setCoverMime] = useState<string>('image/jpeg');
  const [submitting, setSubmitting] = useState(false);
  const { mutateAsync: updateArtist } = useUpdateArtist();

  // Pre-fill whenever the sheet becomes visible
  useEffect(() => {
    if (visible) {
      setStageName(artist.stage_name);
      setCoverUri(null);
      setCoverMime('image/jpeg');
    }
  }, [visible, artist.stage_name]);

  async function pickPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo library access needed',
        'Please allow photo library access so you can change your profile photo.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      setCoverUri(asset.uri);
      setCoverMime(asset.mimeType ?? 'image/jpeg');
    }
  }

  async function handleSave() {
    if (!stageName.trim()) return;
    setSubmitting(true);
    try {
      let newCoverUrl: string | null | undefined = undefined; // undefined = keep existing

      if (coverUri) {
        // Normalise MIME — iOS can report 'image/jpg' which some buckets reject
        const mime = coverMime === 'image/jpg' ? 'image/jpeg' : (coverMime || 'image/jpeg');
        const ext  = mime.split('/')[1] ?? 'jpeg';
        // Unique path every time → no cache collision, no upsert conflict
        const uniquePath = `artists/${profileId}-${Date.now()}.${ext}`;

        let buf: ArrayBuffer;
        try {
          const res = await fetch(coverUri);
          buf = await res.arrayBuffer();
          if (buf.byteLength === 0) throw new Error('File read returned empty data. Try picking the photo again.');
        } catch (fetchErr: any) {
          Alert.alert('Could not read photo', fetchErr?.message ?? 'Try picking the photo again.');
          // Save name/bio without photo
          await updateArtist({ artistId: artist.id, profileId, stageName, bio, genres: genre ? [genre] : undefined });
          onSaved(artist.cover_url, stageName.trim());
          onClose();
          return;
        }

        const { error: uploadErr } = await supabase.storage
          .from('covers')
          .upload(uniquePath, buf, { contentType: mime, upsert: true });

        if (uploadErr) {
          Alert.alert(
            'Photo upload failed',
            `Error: ${uploadErr.message}\n\nMake sure you ran migration 007_storage_fix_v2.sql in Supabase SQL Editor. Your name will still be saved.`,
          );
          await updateArtist({ artistId: artist.id, profileId, stageName, bio, genres: genre ? [genre] : undefined });
          onSaved(artist.cover_url, stageName.trim());
          onClose();
          return;
        }

        const { data: urlData } = supabase.storage.from('covers').getPublicUrl(uniquePath);
        newCoverUrl = `${urlData.publicUrl}?v=${Date.now()}`;
      }

      await updateArtist({
        artistId: artist.id,
        profileId,
        stageName,
        bio,
        coverUrl: newCoverUrl,
        genres: genre ? [genre] : undefined,
      });

      // Tell the parent immediately so the banner updates without waiting for refetch
      onSaved(newCoverUrl !== undefined ? newCoverUrl : artist.cover_url, stageName.trim());
      onClose();
    } catch (e: any) {
      Alert.alert('Save failed', e?.message ?? 'Could not save changes. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const displayPhoto = coverUri ?? artist.cover_url;
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={setupStyles.root} edges={['bottom']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={setupStyles.blob} />

          {/* ── Header with back arrow — padded below the status bar ── */}
          <View style={[editStyles.header, { paddingTop: insets.top + space[2] }]}>
            <Pressable
              onPress={onClose}
              style={editStyles.backBtn}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Text style={editStyles.backArrow}>←</Text>
              <Text style={editStyles.backLabel}>Back</Text>
            </Pressable>
            <Text style={editStyles.headerTitle}>Edit Profile</Text>
            <View style={{ width: 72 }} />
          </View>

          <ScrollView
            contentContainerStyle={[setupStyles.scroll, { paddingBottom: 40 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Photo */}
            <View style={setupStyles.photoSection}>
              <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Change profile photo">
                <View style={setupStyles.avatarRing}>
                  {displayPhoto ? (
                    <Image source={{ uri: displayPhoto }} style={setupStyles.avatar} />
                  ) : (
                    <View style={setupStyles.avatarPlaceholder}>
                      <Text style={{ fontSize: 52 }}>🎤</Text>
                    </View>
                  )}
                  <View style={setupStyles.cameraBadge}>
                    <Text style={{ fontSize: 15 }}>📷</Text>
                  </View>
                </View>
              </Pressable>
              <Text variant="label" color="rgba(251,246,236,0.4)" style={{ marginTop: space[2], letterSpacing: 1.5 }}>
                {coverUri ? 'NEW PHOTO SELECTED' : 'TAP TO CHANGE PHOTO'}
              </Text>
            </View>

            {/* Stage name */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>
                STAGE NAME *
              </Text>
              <TextInput
                value={stageName}
                onChangeText={setStageName}
                placeholder="Your artist name"
                placeholderTextColor="rgba(251,246,236,0.28)"
                style={setupStyles.input}
                returnKeyType="next"
                autoCorrect={false}
                autoCapitalize="words"
              />
            </View>

            {/* Bio */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>BIO</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="Tell fans about yourself and your music…"
                placeholderTextColor="rgba(251,246,236,0.28)"
                multiline
                numberOfLines={5}
                style={[setupStyles.input, setupStyles.bioInput]}
                textAlignVertical="top"
              />
            </View>

            {/* Genre */}
            <View style={setupStyles.field}>
              <Text variant="label" color="rgba(251,246,236,0.5)" style={setupStyles.fieldLabel}>
                PRIMARY GENRE
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space[3] }}>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  {SETUP_GENRES.map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => setGenre(genre === g ? '' : g)}
                      style={[setupStyles.genreChip, genre === g && setupStyles.genreChipSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: genre === g }}
                    >
                      <Text variant="captionMed" color={genre === g ? colors.ink : 'rgba(251,246,236,0.7)'}>{g}</Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>

            {/* ── Save button — large, gold, impossible to miss ── */}
            <View style={editStyles.saveWrap}>
              <Button
                label={submitting ? 'Saving…' : 'Save Changes'}
                onPress={handleSave}
                loading={submitting}
                disabled={!stageName.trim() || submitting}
                fullWidth
                style={editStyles.saveBtn}
              />
              <Pressable
                onPress={onClose}
                style={{ marginTop: space[4], alignItems: 'center' }}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text variant="captionMed" color="rgba(251,246,236,0.4)">Cancel — discard changes</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ── Track edit / delete sheet ──────────────────────────────────────────
function TrackEditSheet({
  visible, onClose, track, artistId,
}: {
  visible: boolean;
  onClose: () => void;
  track: MyTrack | null;
  artistId: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const slideY = useRef(new RNAnimated.Value(SH)).current;

  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverMime, setCoverMime] = useState<string>('image/jpeg');

  const { mutateAsync: updateTrack, isPending: saving } = useUpdateTrack();
  const { mutateAsync: deleteTrack, isPending: deleting } = useDeleteTrack();

  useEffect(() => {
    if (visible && track) {
      setTitle(track.title);
      setGenre(track.genre ?? '');
      setCoverUri(null);
      setCoverMime('image/jpeg');
      RNAnimated.spring(slideY, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 200 }).start();
    } else {
      RNAnimated.timing(slideY, { toValue: SH, duration: 250, useNativeDriver: true }).start();
    }
  }, [visible, track]);

  async function pickCover() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo library access needed',
        'Please allow photo library access to change the track cover.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      setCoverUri(asset.uri);
      setCoverMime(asset.mimeType ?? 'image/jpeg');
    }
  }

  async function handleSave() {
    if (!track || !title.trim()) return;
    try {
      let newCoverUrl: string | null | undefined = undefined;

      if (coverUri) {
        const mime = coverMime === 'image/jpg' ? 'image/jpeg' : (coverMime || 'image/jpeg');
        const ext  = mime.split('/')[1] ?? 'jpeg';
        const path = `tracks/${track.id}-cover-${Date.now()}.${ext}`;
        let buf: ArrayBuffer;
        try {
          buf = await (await fetch(coverUri)).arrayBuffer();
          if (buf.byteLength === 0) throw new Error('Empty file');
        } catch (err: any) {
          Alert.alert('Could not read photo', err?.message ?? 'Try again.');
          return;
        }
        const { error: upErr } = await supabase.storage
          .from('covers')
          .upload(path, buf, { contentType: mime, upsert: true });
        if (upErr) {
          Alert.alert('Cover upload failed', upErr.message);
          return;
        }
        const { data: urlData } = supabase.storage.from('covers').getPublicUrl(path);
        newCoverUrl = `${urlData.publicUrl}?v=${Date.now()}`;
      }

      await updateTrack({
        trackId: track.id,
        artistId,
        title: title.trim(),
        genre: genre || null,
        coverUrl: newCoverUrl,
      });
      Alert.alert('Saved', 'Track updated successfully.');
      onClose();
    } catch (e: any) {
      Alert.alert('Save failed', e?.message ?? 'Please try again.');
    }
  }

  function confirmDelete() {
    if (!track) return;
    Alert.alert(
      'Delete track',
      `Are you sure you want to delete "${track.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTrack({ trackId: track.id, artistId });
              Alert.alert('Deleted', 'Track has been removed.');
              onClose();
            } catch (e: any) {
              Alert.alert('Delete failed', e?.message ?? 'Please try again.');
            }
          },
        },
      ]
    );
  }

  if (!visible || !track) return null;

  const displayCover = coverUri ?? track.cover_url;

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheetContainer}>
        <RNAnimated.View
          style={[
            styles.sheet,
            { backgroundColor: theme.bg, paddingBottom: insets.bottom + space[4] },
            { transform: [{ translateY: slideY }] },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.border }]} />

          {/* Cover preview */}
          <Pressable onPress={pickCover} accessibilityRole="button" accessibilityLabel="Change track cover">
            <View style={trackEditStyles.coverRow}>
              <CoverArt uri={displayCover} size={64} borderRadius={radii.md} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyMed" color={theme.text}>{track.title}</Text>
                <Text variant="caption" color={theme.accent} style={{ marginTop: 2 }}>
                  {coverUri ? 'New cover selected — tap to change' : 'Tap cover to change image'}
                </Text>
              </View>
            </View>
          </Pressable>

          {/* Title */}
          <Text variant="label" color={theme.textMuted} style={[styles.sheetLabel, { marginTop: space[4] }]}>TITLE</Text>
          <View style={[styles.sheetInput, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Track title"
              placeholderTextColor={theme.textMuted}
              style={{ flex: 1, fontSize: 16, color: theme.text, fontFamily: 'Inter_400Regular' }}
              autoCorrect={false}
            />
          </View>

          {/* Genre chips */}
          <Text variant="label" color={theme.textMuted} style={[styles.sheetLabel, { marginTop: space[4] }]}>GENRE</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space[2] }}>
            <View style={{ flexDirection: 'row', gap: space[2], paddingVertical: space[1] }}>
              {SETUP_GENRES.map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setGenre(genre === g ? '' : g)}
                  style={[
                    trackEditStyles.genreChip,
                    { backgroundColor: genre === g ? theme.accent : theme.surface, borderColor: genre === g ? theme.accent : theme.border },
                  ]}
                >
                  <Text variant="captionMed" color={genre === g ? '#fff' : theme.text}>{g}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          {/* Actions */}
          <Button
            label={saving ? 'Saving…' : 'Save Changes'}
            onPress={handleSave}
            loading={saving}
            disabled={!title.trim() || saving || deleting}
            fullWidth
            style={{ marginTop: space[4] }}
          />
          <Pressable
            onPress={confirmDelete}
            style={trackEditStyles.deleteBtn}
            accessibilityRole="button"
            accessibilityLabel="Delete track"
            disabled={deleting}
          >
            <Text variant="captionMed" color={colors.hibiscus}>
              {deleting ? 'Deleting…' : 'Delete track'}
            </Text>
          </Pressable>
        </RNAnimated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Not-an-artist placeholder ──────────────────────────────────────────
function NotArtistCard({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.notArtistCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={{ fontSize: 40, marginBottom: space[3] }}>🎤</Text>
      <Text variant="subtitle" style={{ marginBottom: space[2] }}>Become a creator</Text>
      <Text variant="body" color={theme.textMuted} style={{ textAlign: 'center', marginBottom: space[5] }}>
        Set up your artist profile to upload songs, see your analytics, and get paid.
      </Text>
      <View style={{ gap: space[2], width: '100%' }}>
        {[
          '🎵  Upload unlimited tracks',
          '📊  Real-time analytics',
          '💰  Earn in Liberian Dollars',
        ].map((t) => (
          <View key={t} style={[styles.featureRow, { backgroundColor: theme.bg, borderColor: theme.border }]}>
            <Text variant="captionMed" color={theme.textMuted}>{t}</Text>
          </View>
        ))}
      </View>
      <Button
        label="Create Artist Profile"
        onPress={onPress}
        fullWidth
        style={{ marginTop: space[5] }}
      />
    </View>
  );
}

// ── Main screen ────────────────────────────────────────────────────────
export default function StudioScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { data: artist, isLoading: loadingArtist } = useMyArtist(user?.id ?? null);
  const artistId = artist?.id ?? null;

  const { data: stats, isLoading: loadingStats } = useArtistStats(artistId);
  const { data: chart = [], isLoading: loadingChart } = usePlaysChart(artistId, 14);
  const { data: topTracks = [], isLoading: loadingTop } = useTopTracks(artistId, 5);
  const { data: geo = [], isLoading: loadingGeo } = useListenerGeo(artistId);
  const { data: earnings, isLoading: loadingEarnings } = useEarnings(artistId);
  const { data: withdrawals = [], isLoading: loadingWithdrawals } = useWithdrawals(artistId);
  const { data: myTracks = [], isLoading: loadingMyTracks } = useMyTracks(artistId);

  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editingTrack, setEditingTrack] = useState<MyTrack | null>(null);
  const [isDeletingArtist, setIsDeletingArtist] = useState(false);
  // Immediately reflects the newly saved values without waiting for React Query refetch
  const [liveArtistName, setLiveArtistName] = useState<string | null>(null);
  const [liveCoverUrl, setLiveCoverUrl] = useState<string | null | undefined>(undefined);

  function confirmDeleteArtistProfile() {
    Alert.alert(
      'Delete Artist Profile',
      'This will permanently delete your artist profile, all your tracks, albums, earnings, and play history.\n\nYour listener account will remain active.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you absolutely sure?',
              `All music you uploaded as "${artist?.stage_name}" will be gone forever. This cannot be undone.`,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Artist Profile',
                  style: 'destructive',
                  onPress: deleteArtistProfile,
                },
              ]
            );
          },
        },
      ]
    );
  }

  async function deleteArtistProfile() {
    setIsDeletingArtist(true);
    try {
      const { error } = await supabase.rpc('delete_my_artist_profile');
      if (error) throw error;
      // Invalidate queries so the screen resets to "Not an artist yet"
      queryClient.invalidateQueries({ queryKey: ['my-artist'] });
      queryClient.invalidateQueries({ queryKey: ['artist-stats'] });
      queryClient.invalidateQueries({ queryKey: ['my-tracks'] });
      setLiveArtistName(null);
      setLiveCoverUrl(undefined);
      Alert.alert('Artist profile deleted', 'Your artist profile and all music have been removed. You remain signed in as a listener.');
    } catch (e: any) {
      Alert.alert(
        'Delete failed',
        e?.message ?? 'Could not delete artist profile. Please contact support@audioliberia.com.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsDeletingArtist(false);
    }
  }

  if (!user) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
        <View style={styles.center}>
          <Text style={{ fontSize: 52, marginBottom: space[4] }}>🎙️</Text>
          <Text variant="headline" style={{ marginBottom: space[2], textAlign: 'center' }}>Creator Studio</Text>
          <Text variant="body" color={theme.textMuted} style={{ textAlign: 'center', marginBottom: space[6] }}>
            Sign in to upload music, view your analytics, and withdraw your earnings.
          </Text>
          <Button label="Sign in" onPress={() => router.push('/(auth)/sign-in' as any)} style={{ paddingHorizontal: space[8] }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text variant="headline">Creator Studio</Text>
            {artist && <Text variant="caption" color={theme.textMuted}>{artist.stage_name}</Text>}
          </View>
          {artist && (
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button label="+ Upload" size="sm" onPress={() => router.push('/upload' as any)} />
            </View>
          )}
        </View>

        {/* Not an artist yet */}
        {!loadingArtist && !artist && (
          <NotArtistCard onPress={() => setShowSetup(true)} />
        )}

        {loadingArtist && (
          <View style={{ paddingHorizontal: space[4], gap: space[3] }}>
            <Skeleton height={180} borderRadius={radii.xl} />
          </View>
        )}

        {artist && (
          <>
            {/* Artist banner */}
            <View style={[styles.artistBanner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Pressable
                onPress={() => router.push(`/artist/${artist.id}` as any)}
                style={styles.artistBannerLeft}
                accessibilityRole="button"
                accessibilityLabel="View public profile"
              >
                <View style={[styles.artistAvatar, { backgroundColor: theme.border }]}>
                  {/* liveCoverUrl: set immediately after edit save; falls back to DB value */}
                  <CoverArt
                    uri={liveCoverUrl !== undefined ? liveCoverUrl : artist.cover_url}
                    size={48}
                    borderRadius={radii.pill}
                  />
                </View>
                <View>
                  <Text variant="bodyMed">{liveArtistName ?? artist.stage_name}</Text>
                  <Text variant="caption" color={theme.textMuted}>View public profile →</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setShowEdit(true)}
                style={[styles.editBtn, { borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel="Edit artist profile"
              >
                <Text variant="captionMed" color={theme.accent}>✏ Edit</Text>
              </Pressable>
            </View>

            {/* Stats grid */}
            <View style={styles.statsGrid}>
              <StatCard label="Total plays"   value={fmtPlays(stats?.totalPlays ?? 0)}       loading={loadingStats} />
              <StatCard label="Listeners"     value={fmtPlays(stats?.uniqueListeners ?? 0)}  loading={loadingStats} />
              <StatCard label="Followers"     value={fmtPlays(stats?.followerCount ?? 0)}    loading={loadingStats} />
              <StatCard label="Tracks"        value={String(stats?.trackCount ?? 0)}          loading={loadingStats} />
            </View>

            {/* Plays chart */}
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text variant="subtitle" style={{ marginBottom: space[4] }}>Plays — last 14 days</Text>
              {loadingChart
                ? <Skeleton height={96} borderRadius={radii.md} />
                : <PlaysChart data={chart} height={96} />}
            </View>

            {/* Top tracks */}
            <Text variant="subtitle" style={styles.sectionTitle}>Top tracks</Text>
            {loadingTop
              ? Array.from({ length: 3 }).map((_, i) => (
                  <View key={i} style={styles.trackRow}>
                    <Skeleton width={44} height={44} borderRadius={radii.md} />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Skeleton height={13} width="60%" />
                      <Skeleton height={10} width="35%" />
                    </View>
                    <Skeleton height={13} width={48} />
                  </View>
                ))
              : topTracks.length === 0
                ? (
                  <View style={[styles.emptyBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Text style={{ fontSize: 32, marginBottom: space[3] }}>🎵</Text>
                    <Text variant="bodyMed" style={{ marginBottom: space[1] }}>No tracks yet</Text>
                    <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginBottom: space[4] }}>
                      Upload your first song and start building your audience.
                    </Text>
                    <Button label="Upload track" size="sm" onPress={() => router.push('/upload' as any)} />
                  </View>
                )
                : topTracks.map((t, i) => (
                    <View key={t.id} style={styles.trackRow}>
                      <Text variant="mono" color={theme.textMuted} style={{ width: 20 }}>{i + 1}</Text>
                      <CoverArt uri={t.cover_url} size={44} borderRadius={radii.md} />
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyMed" numberOfLines={1}>{t.title}</Text>
                        <Text variant="caption" color={theme.textMuted}>{fmtPlays(t.playCount)} plays</Text>
                      </View>
                      <View style={[styles.miniBarBg, { backgroundColor: theme.border }]}>
                        <View
                          style={[
                            styles.miniBar,
                            {
                              backgroundColor: theme.accent,
                              width: `${topTracks[0].playCount > 0 ? (t.playCount / topTracks[0].playCount) * 100 : 0}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}

            {/* My Uploads — full track list with edit/delete */}
            <Text variant="subtitle" style={styles.sectionTitle}>My Uploads</Text>
            {loadingMyTracks
              ? Array.from({ length: 3 }).map((_, i) => (
                  <View key={i} style={styles.trackRow}>
                    <Skeleton width={48} height={48} borderRadius={radii.md} />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Skeleton height={13} width="60%" />
                      <Skeleton height={10} width="30%" />
                    </View>
                    <Skeleton height={28} width={28} borderRadius={radii.pill} />
                  </View>
                ))
              : myTracks.length === 0
                ? (
                  <View style={[styles.emptyBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Text style={{ fontSize: 32, marginBottom: space[3] }}>🎵</Text>
                    <Text variant="bodyMed" style={{ marginBottom: space[1] }}>No uploads yet</Text>
                    <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginBottom: space[4] }}>
                      Upload your first song to get started.
                    </Text>
                    <Button label="Upload track" size="sm" onPress={() => router.push('/upload' as any)} />
                  </View>
                )
                : myTracks.map((t) => (
                    <View key={t.id} style={[styles.trackRow, { alignItems: 'center' }]}>
                      <CoverArt uri={t.cover_url} size={48} borderRadius={radii.md} />
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyMed" numberOfLines={1}>{t.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 2 }}>
                          <Text variant="caption" color={theme.textMuted}>{t.genre ?? 'No genre'}</Text>
                          <View style={[
                            trackEditStyles.statusBadge,
                            { backgroundColor: t.status === 'published' ? '#2D8A4E22' : theme.border },
                          ]}>
                            <Text
                              variant="label"
                              style={{ fontSize: 9, letterSpacing: 0.8 }}
                              color={t.status === 'published' ? '#2D8A4E' : theme.textMuted}
                            >
                              {t.status.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Pressable
                        onPress={() => setEditingTrack(t)}
                        style={trackEditStyles.menuBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Edit or delete track"
                        hitSlop={8}
                      >
                        <Text style={{ fontSize: 20, color: theme.textMuted }}>⋯</Text>
                      </Pressable>
                    </View>
                  ))
            }

            {/* Listener geography */}
            {(geo.length > 0 || loadingGeo) && (
              <>
                <Text variant="subtitle" style={styles.sectionTitle}>Listener geography</Text>
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {loadingGeo
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <View key={i} style={styles.geoRow}>
                          <Skeleton height={16} width="40%" />
                          <Skeleton height={16} width="20%" />
                        </View>
                      ))
                    : geo.map((g) => {
                        const pct = (g.count / geo[0].count) * 100;
                        return (
                          <View key={g.country} style={styles.geoRow}>
                            <Text style={{ fontSize: 18, width: 28 }}>{COUNTRY_FLAGS[g.country] ?? '🌍'}</Text>
                            <View style={{ flex: 1, gap: 4 }}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Text variant="captionMed">{countryName(g.country)}</Text>
                                <Text variant="caption" color={theme.textMuted}>{fmtPlays(g.count)}</Text>
                              </View>
                              <View style={[styles.geoBarBg, { backgroundColor: theme.border }]}>
                                <View style={[styles.geoBar, { backgroundColor: theme.accent, width: `${pct}%` }]} />
                              </View>
                            </View>
                          </View>
                        );
                      })}
                </View>
              </>
            )}

            {/* Earnings card */}
            <Text variant="subtitle" style={styles.sectionTitle}>Earnings</Text>
            <View style={[styles.earningsCard, { backgroundColor: theme.accent }]}>
              <View style={styles.earningsRow}>
                <View>
                  <Text variant="label" color="rgba(255,255,255,0.65)" style={{ marginBottom: 2 }}>TOTAL EARNED</Text>
                  {loadingEarnings
                    ? <Skeleton height={34} width={120} borderRadius={6} />
                    : <Text variant="display" color={colors.white}>{fmtLRD(earnings?.total ?? 0)}</Text>}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text variant="label" color="rgba(255,255,255,0.65)" style={{ marginBottom: 2 }}>AVAILABLE</Text>
                  {loadingEarnings
                    ? <Skeleton height={28} width={80} borderRadius={6} />
                    : <Text variant="headline" color={colors.white}>{fmtLRD(earnings?.unpaid ?? 0)}</Text>}
                </View>
              </View>
              <Text variant="caption" color="rgba(255,255,255,0.6)" style={{ marginBottom: space[3] }}>
                L$0.10 per stream · Min. withdrawal: L$1,000
              </Text>
              <Pressable
                style={[styles.withdrawBtn, { backgroundColor: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.4)' }]}
                onPress={() => setShowWithdraw(true)}
              >
                <Text variant="bodyMed" color={colors.white}>Withdraw earnings →</Text>
              </Pressable>
            </View>

            {/* Withdrawal history */}
            {(withdrawals.length > 0 || loadingWithdrawals) && (
              <>
                <Text variant="subtitle" style={styles.sectionTitle}>Withdrawal history</Text>
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {loadingWithdrawals
                    ? Array.from({ length: 2 }).map((_, i) => (
                        <View key={i} style={styles.wRow}>
                          <View style={{ flex: 1, gap: 6 }}>
                            <Skeleton height={13} width="50%" />
                            <Skeleton height={10} width="70%" />
                          </View>
                          <Skeleton height={13} width={64} />
                        </View>
                      ))
                    : withdrawals.map((w) => <WithdrawalRow_ key={w.id} w={w} />)}
                </View>
              </>
            )}

            {/* ── Danger zone ── */}
            <Text
              variant="label"
              color="#C0392B"
              style={[styles.sectionTitle, { marginTop: space[5], letterSpacing: 1 }]}
            >
              DANGER ZONE
            </Text>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: '#C0392B33', marginBottom: space[2] }]}>
              <Pressable
                onPress={confirmDeleteArtistProfile}
                disabled={isDeletingArtist}
                style={({ pressed }) => [
                  dangerStyles.row,
                  { opacity: pressed || isDeletingArtist ? 0.6 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Delete artist profile"
              >
                <View style={dangerStyles.iconWrap}>
                  <Ionicons name="trash-outline" size={20} color="#C0392B" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMed" color="#C0392B">Delete Artist Profile</Text>
                  <Text variant="caption" color={theme.textMuted} style={{ marginTop: 2 }}>
                    Removes all tracks, albums, earnings and your artist page. Your listener account stays.
                  </Text>
                </View>
                {isDeletingArtist
                  ? <ActivityIndicator size="small" color="#C0392B" />
                  : <Ionicons name="chevron-forward" size={16} color="#C0392B" />}
              </Pressable>
            </View>
          </>
        )}

        <View style={{ height: space[8] }} />
      </ScrollView>

      {artist && (
        <WithdrawalSheet
          visible={showWithdraw}
          onClose={() => setShowWithdraw(false)}
          unpaid={earnings?.unpaid ?? 0}
          artistId={artist.id}
        />
      )}

      {user && (
        <ArtistSetupSheet
          visible={showSetup}
          onClose={() => setShowSetup(false)}
          onCreated={(url, name) => {
            setLiveCoverUrl(url);
            setLiveArtistName(name);
          }}
          profileId={user.id}
        />
      )}

      {user && artist && (
        <ArtistEditSheet
          visible={showEdit}
          onClose={() => setShowEdit(false)}
          onSaved={(url, name) => {
            setLiveCoverUrl(url);
            setLiveArtistName(name);
          }}
          artist={artist}
          profileId={user.id}
        />
      )}

      {artist && (
        <TrackEditSheet
          visible={!!editingTrack}
          onClose={() => setEditingTrack(null)}
          track={editingTrack}
          artistId={artist.id}
        />
      )}
    </SafeAreaView>
  );
}

// ── Main styles ────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: space[8] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[4],
  },

  artistBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: space[4],
    marginBottom: space[4],
    padding: space[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  artistBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: space[3], flex: 1 },
  artistAvatar: { borderRadius: radii.pill, overflow: 'hidden' },
  verifiedBadge: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radii.pill,
  },
  editBtn: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
    borderWidth: 1,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
    paddingHorizontal: space[4],
    marginBottom: space[4],
  },
  statCard: {
    width: '47%',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: space[3],
  },

  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space[4],
    marginHorizontal: space[4],
    marginBottom: space[4],
  },

  sectionTitle: {
    paddingHorizontal: space[4],
    marginBottom: space[3],
    marginTop: space[2],
  },

  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  miniBarBg: { width: 60, height: 4, borderRadius: 2, overflow: 'hidden' },
  miniBar: { height: 4, borderRadius: 2 },

  emptyBox: {
    margin: space[4],
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: space[5],
    alignItems: 'center',
  },

  featureRow: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.md,
    borderWidth: 1,
  },

  geoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  geoBarBg: { height: 4, borderRadius: 2, overflow: 'hidden' },
  geoBar: { height: 4, borderRadius: 2 },

  earningsCard: {
    borderRadius: radii.xl,
    padding: space[5],
    marginHorizontal: space[4],
    marginBottom: space[4],
  },
  earningsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: space[4],
  },
  withdrawBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },

  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space[3],
  },

  notArtistCard: {
    margin: space[4],
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: space[5],
    alignItems: 'center',
  },

  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheetContainer: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  sheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: space[5],
    paddingTop: space[3],
  },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: space[4] },
  sheetLabel: { marginBottom: space[2], letterSpacing: 1 },
  methodRow: { flexDirection: 'row', gap: space[2], marginBottom: space[4], flexWrap: 'wrap' },
  methodBtn: { paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radii.pill, borderWidth: 1 },
  sheetInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    marginBottom: space[1],
  },
});

// ── Setup styles ───────────────────────────────────────────────────────
const setupStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.terra,
  },
  blob: {
    position: 'absolute',
    top: -80,
    right: -80,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(212,162,89,0.12)',
  },
  header: {
    paddingHorizontal: space[5],
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.pill,
    backgroundColor: 'rgba(251,246,236,0.15)',
    alignSelf: 'flex-start',
  },
  scroll: { paddingBottom: space[10] ?? 48 },

  photoSection: {
    alignItems: 'center',
    paddingTop: space[4],
    paddingBottom: space[3],
  },
  avatarRing: {
    width: 130,
    height: 130,
    borderRadius: 65,
    padding: 3,
    backgroundColor: 'rgba(212,162,89,0.35)',
    position: 'relative',
  },
  avatar: { width: 124, height: 124, borderRadius: 62 },
  avatarPlaceholder: {
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: 'rgba(251,246,236,0.08)',
    borderWidth: 2,
    borderColor: 'rgba(251,246,236,0.18)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.terra,
  },

  titleBlock: {
    paddingHorizontal: space[5],
    paddingTop: space[5],
    paddingBottom: space[2],
  },

  field: { paddingHorizontal: space[5], paddingTop: space[4] },
  fieldLabel: { marginBottom: space[2], letterSpacing: 1 },

  input: {
    backgroundColor: 'rgba(251,246,236,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.18)',
    borderRadius: radii.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    color: colors.paper,
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
  },
  bioInput: { height: 130, paddingTop: space[3] },

  genreChip: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.pill,
    backgroundColor: 'rgba(251,246,236,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.18)',
  },
  genreChipSelected: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },

  perksCard: {
    marginHorizontal: space[5],
    marginTop: space[6],
    backgroundColor: 'rgba(251,246,236,0.07)',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(251,246,236,0.13)',
    padding: space[4],
    gap: space[3],
  },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },

  footer: { paddingHorizontal: space[5], paddingTop: space[6] },
  createBtn: { backgroundColor: colors.gold },
});

// ── Edit-sheet-specific styles ─────────────────────────────────────────
const editStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(251,246,236,0.12)',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: space[2],
    paddingRight: space[3],
    minWidth: 72,
  },
  backArrow: {
    fontSize: 20,
    color: colors.gold,
    lineHeight: 24,
  },
  backLabel: {
    fontSize: 15,
    color: colors.gold,
    fontFamily: 'Inter_500Medium',
  },
  headerTitle: {
    fontSize: 16,
    color: colors.paper,
    fontFamily: 'Inter_700Bold',
  },
  saveWrap: {
    paddingHorizontal: space[5],
    paddingTop: space[7],
  },
  saveBtn: {
    backgroundColor: colors.gold,
  },
});

// ── Withdrawal sheet styles ────────────────────────────────────────────
const wStyles = StyleSheet.create({
  infoBox: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space[4],
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  platformGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  platformTile: {
    width: '47%',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space[3],
    alignItems: 'center',
    gap: space[1],
  },
  comingSoonBadge: {
    paddingHorizontal: space[2],
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
    marginTop: space[1],
  },
});

// ── Danger zone styles ─────────────────────────────────────────────────
const dangerStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#C0392B18',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// ── Track edit sheet styles ─────────────────────────────────────────────
const trackEditStyles = StyleSheet.create({
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    borderRadius: radii.md,
  },
  genreChip: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  deleteBtn: {
    alignItems: 'center',
    paddingVertical: space[4],
    marginTop: space[2],
  },
  menuBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
});
