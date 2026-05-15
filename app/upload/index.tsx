import React, { useState, useCallback } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';

import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Button } from '../../src/design-system/Button';
import { CoverArt } from '../../src/components/CoverArt';
import { space, radii, colors } from '../../src/design-system/tokens';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/hooks/useAuth';
import { useMyArtist } from '../../src/features/catalog/useCatalog';

const { width: SW } = Dimensions.get('window');

const GENRES = ['Hipco', 'Gbema', 'Afrobeats', 'Gospel', 'R&B', 'Reggae', 'Jazz', 'Traditional', 'Afropop', 'Dancehall'];
const LANGUAGES = ['English', 'Kpelle', 'Bassa', 'Vai', 'Dan', 'Mende', 'Fula', 'Twi', 'Yoruba', 'Pidgin'];

interface Split {
  name: string;
  percent: string;
}

interface UploadForm {
  fileUri: string;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
  title: string;
  genre: string;
  language: string;
  explicit: boolean;
  allowDownload: boolean;
  coverUri: string | null;
  coverMime: string;
  splits: Split[];
  lyrics: string;
}

const DEFAULT_FORM: UploadForm = {
  fileUri: '', fileName: '', fileMimeType: '', fileSize: 0,
  title: '', genre: 'Afrobeats', language: 'English',
  explicit: false, allowDownload: true,
  coverUri: null, coverMime: 'image/jpeg', splits: [], lyrics: '',
};

function fmt_size(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function strip_ext(name: string) {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');
}

function uuid_v4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ── Step indicator ─────────────────────────────────────────────────────
function StepDots({ step }: { step: 1 | 2 | 3 }) {
  const theme = useTheme();
  return (
    <View style={styles.dots}>
      {[1, 2, 3].map((s) => (
        <View
          key={s}
          style={[
            styles.dot,
            { backgroundColor: s <= step ? theme.accent : theme.border },
            s === step && { width: 24 },
          ]}
        />
      ))}
    </View>
  );
}

// ── Success screen ─────────────────────────────────────────────────────
function SuccessScreen({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const bounce = useSharedValue(0);
  React.useEffect(() => {
    bounce.value = withSpring(1, { damping: 8, stiffness: 120 });
  }, []);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: bounce.value }],
    opacity: bounce.value,
  }));
  return (
    <View style={[styles.successRoot, { backgroundColor: theme.bg }]}>
      <Animated.View style={[styles.successCircle, { backgroundColor: theme.accent }, style]}>
        <Text style={{ fontSize: 52 }}>✓</Text>
      </Animated.View>
      <Text variant="headline" style={{ marginTop: space[5], marginBottom: space[2] }}>
        Track submitted!
      </Text>
      <Text variant="body" color={theme.textMuted} style={{ textAlign: 'center', maxWidth: 280 }}>
        Your track is being processed. It will appear in your library once it's ready — usually within a minute.
      </Text>
      <View style={{ marginTop: space[6], width: '100%', paddingHorizontal: space[4] }}>
        <Button label="Back to Studio" onPress={onDone} fullWidth />
      </View>
    </View>
  );
}

// ── Step 1: File picker ────────────────────────────────────────────────
function Step1({
  form, onUpdate, onNext,
}: { form: UploadForm; onUpdate: (p: Partial<UploadForm>) => void; onNext: () => void }) {
  const theme = useTheme();
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const AnimPressable = Animated.createAnimatedComponent(Pressable);

  async function pickFile() {
    scale.value = withSpring(0.96, {}, () => { scale.value = withSpring(1); });
    const result = await DocumentPicker.getDocumentAsync({
      type: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/wav', 'audio/x-wav', 'audio/*'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    onUpdate({
      fileUri: asset.uri,
      fileName: asset.name,
      fileMimeType: asset.mimeType ?? 'audio/mpeg',
      fileSize: asset.size ?? 0,
      title: strip_ext(asset.name),
    });
  }

  const hasFile = !!form.fileUri;

  return (
    <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
      <Text variant="headline" style={{ marginBottom: space[2] }}>Pick your track</Text>
      <Text variant="body" color={theme.textMuted} style={{ marginBottom: space[6] }}>
        MP3, M4A, AAC, FLAC or WAV · Max 200 MB
      </Text>

      <AnimPressable
        style={[
          styles.dropZone,
          { borderColor: hasFile ? theme.accent : theme.border, backgroundColor: theme.surface },
          scaleStyle,
        ]}
        onPress={pickFile}
        accessibilityRole="button"
        accessibilityLabel="Pick audio file"
      >
        {hasFile ? (
          <View style={styles.fileInfo}>
            <Text style={{ fontSize: 40, marginBottom: space[3] }}>🎵</Text>
            <Text variant="bodyMed" numberOfLines={2} style={{ textAlign: 'center', marginBottom: space[2] }}>
              {form.fileName}
            </Text>
            <View style={[styles.badge, { backgroundColor: theme.accent }]}>
              <Text variant="label" color={colors.white}>
                {form.fileMimeType.split('/')[1]?.toUpperCase() ?? 'AUDIO'} · {fmt_size(form.fileSize)}
              </Text>
            </View>
            <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[3] }}>
              Tap to change file
            </Text>
          </View>
        ) : (
          <View style={styles.fileInfo}>
            <Text style={{ fontSize: 52, marginBottom: space[4] }}>⬆</Text>
            <Text variant="bodyMed" color={theme.textMuted}>Tap to browse files</Text>
            <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[1] }}>
              MP3 · M4A · AAC · FLAC · WAV
            </Text>
          </View>
        )}
      </AnimPressable>

      <View style={styles.stepFooter}>
        <Button
          label="Continue"
          onPress={onNext}
          disabled={!hasFile}
          fullWidth
        />
      </View>
    </ScrollView>
  );
}

// ── Genre/language chip picker ─────────────────────────────────────────
function ChipPicker({
  options, value, onChange,
}: { options: string[]; value: string; onChange: (v: string) => void }) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: space[2], paddingVertical: space[1] }}>
        {options.map((o) => (
          <Pressable
            key={o}
            style={[
              styles.chipBtn,
              {
                backgroundColor: value === o ? theme.accent : theme.surface,
                borderColor: value === o ? theme.accent : theme.border,
              },
            ]}
            onPress={() => onChange(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === o }}
          >
            <Text variant="captionMed" color={value === o ? colors.white : theme.text}>{o}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

// ── Step 2: Metadata ───────────────────────────────────────────────────
function Step2({
  form, onUpdate, onNext, onBack,
}: { form: UploadForm; onUpdate: (p: Partial<UploadForm>) => void; onNext: () => void; onBack: () => void }) {
  const theme = useTheme();

  async function pickCover() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      const rawMime = asset.mimeType ?? 'image/jpeg';
      const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      onUpdate({ coverUri: asset.uri, coverMime: mime });
    }
  }

  function addSplit() {
    onUpdate({ splits: [...form.splits, { name: '', percent: '' }] });
  }

  function updateSplit(i: number, patch: Partial<Split>) {
    const splits = form.splits.map((s, idx) => idx === i ? { ...s, ...patch } : s);
    onUpdate({ splits });
  }

  function removeSplit(i: number) {
    onUpdate({ splits: form.splits.filter((_, idx) => idx !== i) });
  }

  const totalSplit = form.splits.reduce((sum, s) => sum + (parseFloat(s.percent) || 0), 0);
  const splitsValid = form.splits.length === 0 || (totalSplit <= 100 && form.splits.every((s) => s.name.trim() && s.percent));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text variant="headline" style={{ marginBottom: space[5] }}>Track details</Text>

        {/* Cover art */}
        <Text variant="label" color={theme.textMuted} style={styles.fieldLabel}>COVER ART</Text>
        <Pressable onPress={pickCover} accessibilityRole="button" accessibilityLabel="Pick cover art">
          <View style={[styles.coverPickArea, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {form.coverUri ? (
              <CoverArt uri={form.coverUri} size={120} borderRadius={radii.lg} />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Text style={{ fontSize: 32 }}>🖼</Text>
                <Text variant="caption" color={theme.textMuted} style={{ marginTop: space[2] }}>Tap to add cover</Text>
              </View>
            )}
          </View>
        </Pressable>

        {/* Title */}
        <Text variant="label" color={theme.textMuted} style={styles.fieldLabel}>TITLE *</Text>
        <TextInput
          value={form.title}
          onChangeText={(t) => onUpdate({ title: t })}
          placeholder="Track title"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          returnKeyType="done"
        />

        {/* Genre */}
        <Text variant="label" color={theme.textMuted} style={styles.fieldLabel}>GENRE</Text>
        <ChipPicker options={GENRES} value={form.genre} onChange={(v) => onUpdate({ genre: v })} />

        {/* Language */}
        <Text variant="label" color={theme.textMuted} style={[styles.fieldLabel, { marginTop: space[4] }]}>LANGUAGE</Text>
        <ChipPicker options={LANGUAGES} value={form.language} onChange={(v) => onUpdate({ language: v })} />

        {/* Toggles */}
        <View style={[styles.toggleRow, { borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyMed">Explicit content</Text>
            <Text variant="caption" color={theme.textMuted}>Contains explicit language or themes</Text>
          </View>
          <Switch
            value={form.explicit}
            onValueChange={(v) => onUpdate({ explicit: v })}
            trackColor={{ true: theme.accent, false: theme.border }}
            thumbColor={colors.white}
          />
        </View>
        <View style={[styles.toggleRow, { borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyMed">Allow download</Text>
            <Text variant="caption" color={theme.textMuted}>Fans can save this track offline</Text>
          </View>
          <Switch
            value={form.allowDownload}
            onValueChange={(v) => onUpdate({ allowDownload: v })}
            trackColor={{ true: theme.accent, false: theme.border }}
            thumbColor={colors.white}
          />
        </View>

        {/* Lyrics */}
        <Text variant="label" color={theme.textMuted} style={[styles.fieldLabel, { marginTop: space[5] }]}>
          LYRICS <Text variant="caption" color={theme.textMuted}>(optional · LRC or plain text)</Text>
        </Text>
        <TextInput
          value={form.lyrics}
          onChangeText={(t) => onUpdate({ lyrics: t })}
          placeholder={`[00:12.00] First line of lyrics\n[00:15.50] Second line\n\nOr just paste plain lyrics here`}
          placeholderTextColor={theme.textMuted}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          style={[
            styles.input,
            styles.lyricsInput,
            { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        />

        {/* Royalty splits */}
        <View style={styles.sectionHeader}>
          <Text variant="subtitle">Royalty splits</Text>
          {form.splits.length < 4 && (
            <Pressable onPress={addSplit} accessibilityRole="button" accessibilityLabel="Add royalty split">
              <Text variant="captionMed" color={theme.accent}>+ Add</Text>
            </Pressable>
          )}
        </View>
        {form.splits.length === 0 ? (
          <Text variant="caption" color={theme.textMuted} style={{ marginBottom: space[3] }}>
            Add collaborators to automatically split earnings.
          </Text>
        ) : (
          form.splits.map((s, i) => (
            <View key={i} style={[styles.splitRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <TextInput
                value={s.name}
                onChangeText={(v) => updateSplit(i, { name: v })}
                placeholder="Collaborator name"
                placeholderTextColor={theme.textMuted}
                style={[styles.splitName, { color: theme.text }]}
              />
              <TextInput
                value={s.percent}
                onChangeText={(v) => updateSplit(i, { percent: v.replace(/[^0-9.]/g, '') })}
                placeholder="0"
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
                style={[styles.splitPct, { color: theme.text }]}
              />
              <Text variant="caption" color={theme.textMuted}>%</Text>
              <Pressable onPress={() => removeSplit(i)} hitSlop={8} accessibilityLabel="Remove split">
                <Text style={{ fontSize: 16, color: theme.textMuted }}>✕</Text>
              </Pressable>
            </View>
          ))
        )}
        {form.splits.length > 0 && (
          <Text
            variant="caption"
            color={totalSplit > 100 ? colors.hibiscus : theme.textMuted}
            style={{ marginBottom: space[3] }}
          >
            Total allocated: {totalSplit.toFixed(0)}% {totalSplit > 100 ? '(exceeds 100%)' : ''}
          </Text>
        )}

        <View style={[styles.stepFooter, { gap: space[3] }]}>
          <Button label="Back" variant="secondary" onPress={onBack} style={{ flex: 1 }} />
          <Button
            label="Continue"
            onPress={onNext}
            disabled={!form.title.trim() || !splitsValid}
            style={{ flex: 2 }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Step 3: Review & publish ───────────────────────────────────────────
function Step3({
  form, onBack, onPublish, uploading, progress,
}: {
  form: UploadForm; onBack: () => void;
  onPublish: () => void; uploading: boolean; progress: string;
}) {
  const theme = useTheme();

  const pulse = useSharedValue(1);
  React.useEffect(() => {
    if (uploading) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.04, { duration: 700, easing: Easing.inOut(Easing.sin) }),
          withTiming(1.0, { duration: 700, easing: Easing.inOut(Easing.sin) })
        ), -1, true
      );
    } else {
      pulse.value = withTiming(1);
    }
  }, [uploading]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  return (
    <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
      <Text variant="headline" style={{ marginBottom: space[5] }}>Review & publish</Text>

      {/* Cover + title */}
      <View style={styles.reviewCard}>
        <View style={[styles.reviewCover, { backgroundColor: theme.surface }]}>
          {form.coverUri
            ? <CoverArt uri={form.coverUri} size={88} borderRadius={radii.lg} />
            : <Text style={{ fontSize: 36 }}>🎵</Text>}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyMed" numberOfLines={2}>{form.title}</Text>
          <Text variant="caption" color={theme.textMuted}>{form.genre} · {form.language}</Text>
          <View style={{ flexDirection: 'row', gap: space[2], marginTop: 2 }}>
            {form.explicit && (
              <View style={[styles.badge, { backgroundColor: theme.border }]}>
                <Text variant="label" color={theme.textMuted}>E</Text>
              </View>
            )}
            {form.allowDownload && (
              <View style={[styles.badge, { backgroundColor: theme.border }]}>
                <Text variant="label" color={theme.textMuted}>⬇ Download</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* File info */}
      <View style={[styles.infoRow, { borderColor: theme.border }]}>
        <Text variant="captionMed" color={theme.textMuted}>File</Text>
        <Text variant="caption" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }} color={theme.text}>
          {form.fileName}
        </Text>
      </View>
      <View style={[styles.infoRow, { borderColor: theme.border }]}>
        <Text variant="captionMed" color={theme.textMuted}>Size</Text>
        <Text variant="caption" color={theme.text}>{fmt_size(form.fileSize)}</Text>
      </View>

      {/* Royalty splits */}
      {form.splits.length > 0 && (
        <>
          <Text variant="label" color={theme.textMuted} style={[styles.fieldLabel, { marginTop: space[4] }]}>
            ROYALTY SPLITS
          </Text>
          {form.splits.map((s, i) => (
            <View key={i} style={[styles.infoRow, { borderColor: theme.border }]}>
              <Text variant="captionMed" color={theme.text}>{s.name}</Text>
              <Text variant="caption" color={theme.textMuted}>{s.percent}%</Text>
            </View>
          ))}
        </>
      )}

      {/* Upload status */}
      {uploading && (
        <Animated.View style={[styles.uploadStatus, { backgroundColor: theme.surface }, pulseStyle]}>
          <ActivityIndicator color={theme.accent} size="small" style={{ marginRight: space[3] }} />
          <Text variant="captionMed" color={theme.textMuted}>{progress}</Text>
        </Animated.View>
      )}

      <View style={[styles.stepFooter, { gap: space[3] }]}>
        <Button label="Back" variant="secondary" onPress={onBack} disabled={uploading} style={{ flex: 1 }} />
        <Button
          label={uploading ? 'Uploading…' : 'Publish'}
          onPress={onPublish}
          loading={uploading}
          style={{ flex: 2 }}
        />
      </View>
    </ScrollView>
  );
}

// ── Main wizard ────────────────────────────────────────────────────────
export default function UploadScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { data: artist } = useMyArtist(user?.id ?? null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<UploadForm>(DEFAULT_FORM);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [done, setDone] = useState(false);

  const update = useCallback((patch: Partial<UploadForm>) => {
    setForm((f) => ({ ...f, ...patch }));
  }, []);

  async function publish() {
    if (!user) { Alert.alert('Sign in required', 'Please sign in to upload tracks.'); return; }
    if (!artist) { Alert.alert('Artist profile required', 'You need an artist profile to upload tracks.'); return; }

    setUploading(true);
    try {
      const trackId = uuid_v4();

      // 1. Upload audio — use arrayBuffer (more reliable than blob in React Native)
      setProgress('Uploading audio…');
      const ext = form.fileName.split('.').pop() ?? 'mp3';
      const audioPath = `${artist.id}/${trackId}.${ext}`;
      const audioBuf = await (await fetch(form.fileUri)).arrayBuffer();
      const { error: audioErr } = await supabase.storage
        .from('audio')
        .upload(audioPath, audioBuf, { contentType: form.fileMimeType, upsert: false });
      if (audioErr) throw new Error(`Audio upload failed: ${audioErr.message}`);

      const { data: audioUrlData } = supabase.storage.from('audio').getPublicUrl(audioPath);
      const audioUrl = audioUrlData.publicUrl;

      // 2. Upload cover art (if any)
      setProgress('Uploading cover art…');
      let coverUrl: string | null = null;
      if (form.coverUri) {
        const coverMime = form.coverMime || 'image/jpeg';
        const coverExt  = coverMime.split('/')[1] ?? 'jpeg';
        const coverPath = `tracks/${trackId}.${coverExt}`;
        const coverBuf  = await (await fetch(form.coverUri)).arrayBuffer();
        const { error: coverErr } = await supabase.storage
          .from('covers')
          .upload(coverPath, coverBuf, { contentType: coverMime, upsert: false });
        if (!coverErr) {
          const { data: coverUrlData } = supabase.storage.from('covers').getPublicUrl(coverPath);
          coverUrl = coverUrlData.publicUrl;
        }
      }

      // 3. Insert track row — status published immediately so it appears in feeds
      setProgress('Creating track record…');
      const mockPeaks = Array.from({ length: 200 }, (_, i) => 0.2 + 0.6 * Math.abs(Math.sin(i * 0.31 + 0.4)));
      const { error: trackErr } = await supabase.from('tracks').insert({
        id: trackId,
        artist_id: artist.id,
        title: form.title.trim(),
        audio_url: audioUrl,
        cover_url: coverUrl,
        lyrics: form.lyrics.trim() || null,
        genre: form.genre,
        language: form.language,
        explicit: form.explicit,
        allow_download: form.allowDownload,
        allow_remix: false,
        status: 'published',
        duration_seconds: 0,
        waveform_peaks: mockPeaks,
      } as any);
      if (trackErr) throw new Error(`Track insert failed: ${trackErr.message}`);

      // 4. Insert royalty splits
      if (form.splits.length > 0) {
        const splitsPayload = form.splits
          .filter((s) => s.name.trim() && s.percent)
          .map((s) => ({
            track_id: trackId,
            payee_profile_id: null,
            payee_name: s.name.trim(),
            percent: parseFloat(s.percent),
          }));
        if (splitsPayload.length > 0) {
          await supabase.from('royalty_splits').insert(splitsPayload as any);
        }
      }

      // 5. Fire-and-forget: update waveform peaks + duration via edge function
      setProgress('Finalising…');
      supabase.functions.invoke('process-track', { body: { trackId } }).catch(() => {});

      setDone(true);
    } catch (err: any) {
      Alert.alert('Upload failed', err?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setUploading(false);
      setProgress('');
    }
  }

  if (done) {
    return <SuccessScreen onDone={() => router.replace('/(tabs)/studio' as any)} />;
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Text style={{ fontSize: 20, color: theme.textMuted }}>←</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <StepDots step={step} />
          <Text variant="label" color={theme.textMuted} style={{ marginTop: 4 }}>
            STEP {step} OF 3
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Steps */}
      {step === 1 && (
        <Step1 form={form} onUpdate={update} onNext={() => setStep(2)} />
      )}
      {step === 2 && (
        <Step2
          form={form}
          onUpdate={update}
          onNext={() => setStep(3)}
          onBack={() => setStep(1)}
        />
      )}
      {step === 3 && (
        <Step3
          form={form}
          onBack={() => setStep(2)}
          onPublish={publish}
          uploading={uploading}
          progress={progress}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { height: 6, width: 6, borderRadius: 3 },

  // Step content
  stepContent: { paddingHorizontal: space[4], paddingBottom: space[8], paddingTop: space[2] },
  stepFooter: { flexDirection: 'row', marginTop: space[6] },

  // Step 1 drop zone
  dropZone: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 220,
    marginBottom: space[4],
  },
  fileInfo: { alignItems: 'center', padding: space[6] },
  badge: { paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radii.pill },

  // Step 2 fields
  fieldLabel: { marginBottom: space[2], marginTop: space[4], letterSpacing: 1 },
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  lyricsInput: {
    minHeight: 140,
    paddingTop: space[3],
    fontFamily: 'JetBrainsMono_500Medium',
    fontSize: 12,
    lineHeight: 18,
  },
  coverPickArea: {
    width: 120,
    height: 120,
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[4],
    overflow: 'hidden',
  },
  coverPlaceholder: { alignItems: 'center' },
  chipBtn: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space[5],
    marginBottom: space[3],
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    marginBottom: space[2],
  },
  splitName: { flex: 1, fontSize: 14, fontFamily: 'Inter_400Regular' },
  splitPct: { width: 44, fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'right' },

  // Step 3
  reviewCard: {
    flexDirection: 'row',
    gap: space[4],
    marginBottom: space[4],
  },
  reviewCover: {
    width: 88,
    height: 88,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space[4],
  },
  uploadStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    padding: space[4],
    marginTop: space[4],
  },

  // Success
  successRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  successCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
