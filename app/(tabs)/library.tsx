import React, { useState, useRef, useMemo } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  RefreshControl,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/design-system/ThemeContext';
import { Text } from '../../src/design-system/Text';
import { Chip } from '../../src/design-system/Chip';
import { Skeleton } from '../../src/components/Skeleton';
import { CoverArt } from '../../src/components/CoverArt';
import { space, radii, colors } from '../../src/design-system/tokens';
import { useAuth } from '../../src/hooks/useAuth';
import {
  useUserPlaylists,
  useCreatePlaylist,
  useDeletePlaylist,
  useLikedTracks,
  useFollowedArtists,
  toPlayerTrack,
  type TrackRow,
  type ArtistRow,
  type PlaylistRow,
} from '../../src/features/catalog/useCatalog';
import { usePlayerStore } from '../../src/stores/player';
import { audioService } from '../../src/lib/audio';
import { fmtDuration } from '../../src/features/catalog/mockData';
import { useDownloadsStore, downloadedToPlayerTrack } from '../../src/stores/downloads';
import type { DownloadedTrack } from '../../src/lib/downloads';

const FILTERS = ['Playlists', 'Songs', 'Artists', 'Downloads'] as const;
type Filter = typeof FILTERS[number];

// ── Create Playlist Sheet ──────────────────────────────────────────────
function CreatePlaylistSheet({
  visible,
  onClose,
  userId,
}: {
  visible: boolean;
  onClose: () => void;
  userId: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const createPlaylist = useCreatePlaylist(userId);

  async function handleCreate() {
    const trimmed = title.trim();
    if (!trimmed) {
      Alert.alert('Name required', 'Please enter a name for your playlist.');
      return;
    }
    try {
      await createPlaylist.mutateAsync({ title: trimmed, isPublic });
      setTitle('');
      setIsPublic(false);
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not create playlist. Try again.');
    }
  }

  function handleClose() {
    setTitle('');
    setIsPublic(false);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <Pressable style={sheetStyles.backdrop} onPress={handleClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={sheetStyles.avoidView}
      >
        <View
          style={[
            sheetStyles.sheet,
            { backgroundColor: theme.surface, paddingBottom: insets.bottom + space[4] },
          ]}
        >
          {/* Handle */}
          <View style={[sheetStyles.handle, { backgroundColor: theme.border }]} />

          <Text variant="subtitle" style={sheetStyles.sheetTitle}>New Playlist</Text>

          {/* Name input */}
          <Text variant="caption" color={theme.textMuted} style={sheetStyles.label}>Playlist name</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="My Playlist"
            placeholderTextColor={theme.textMuted}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            autoFocus
            style={[
              sheetStyles.input,
              {
                color: theme.text,
                backgroundColor: theme.bg,
                borderColor: theme.border,
              },
            ]}
          />

          {/* Public toggle */}
          <View style={sheetStyles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyMed">Make public</Text>
              <Text variant="caption" color={theme.textMuted}>
                {isPublic ? 'Anyone can find this playlist' : 'Only you can see this playlist'}
              </Text>
            </View>
            <Switch
              value={isPublic}
              onValueChange={setIsPublic}
              trackColor={{ false: theme.border, true: theme.accent }}
              thumbColor={colors.white}
            />
          </View>

          {/* Buttons */}
          <View style={sheetStyles.btnRow}>
            <Pressable
              style={[sheetStyles.cancelBtn, { borderColor: theme.border }]}
              onPress={handleClose}
            >
              <Text variant="bodyMed" color={theme.textMuted}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[
                sheetStyles.createBtn,
                { backgroundColor: theme.accent, opacity: createPlaylist.isPending ? 0.6 : 1 },
              ]}
              onPress={handleCreate}
              disabled={createPlaylist.isPending}
            >
              {createPlaylist.isPending ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text variant="bodyMed" color={colors.white}>Create</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Playlist card ──────────────────────────────────────────────────────
function PlaylistCard({
  pl,
  onPress,
  onMenuPress,
}: {
  pl: PlaylistRow;
  onPress: () => void;
  onMenuPress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { paddingHorizontal: 0, marginHorizontal: space[2] }]}>
      {/* Tappable main area — opens playlist */}
      <Pressable
        style={({ pressed }) => [
          styles.rowMain,
          { backgroundColor: pressed ? theme.surface : 'transparent' },
        ]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Open playlist ${pl.title}`}
      >
        <View style={[styles.coverSq, { backgroundColor: theme.surface }]}>
          {pl.cover_url ? (
            <CoverArt uri={pl.cover_url} size={56} borderRadius={radii.md} />
          ) : (
            <View style={[styles.coverSq, styles.playlistPlaceholder, { backgroundColor: theme.accent + '22' }]}>
              <Ionicons name="musical-notes" size={24} color={theme.accent} />
            </View>
          )}
        </View>
        <View style={styles.rowInfo}>
          <Text variant="bodyMed" numberOfLines={1}>{pl.title}</Text>
          <Text variant="caption" color={theme.textMuted}>
            Playlist · {pl.is_public ? 'Public' : 'Private'}
          </Text>
        </View>
      </Pressable>

      {/* Options button — separate so it doesn't open the playlist */}
      <Pressable
        onPress={onMenuPress}
        hitSlop={12}
        style={styles.menuBtn}
        accessibilityRole="button"
        accessibilityLabel="Playlist options"
      >
        <Ionicons name="ellipsis-vertical" size={20} color={theme.textMuted} />
      </Pressable>
    </View>
  );
}

// ── Track row ──────────────────────────────────────────────────────────
function TrackItem({ track, onPress }: { track: TrackRow; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surface : 'transparent' }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[styles.coverSq, { backgroundColor: theme.surface }]}>
        <CoverArt uri={track.cover_url ?? track.albums?.cover_url ?? track.artists?.cover_url} size={56} borderRadius={radii.md} />
      </View>
      <View style={styles.rowInfo}>
        <Text variant="bodyMed" numberOfLines={1}>{track.title}</Text>
        <Text variant="caption" color={theme.textMuted} numberOfLines={1}>
          {track.artists?.stage_name ?? '—'}
        </Text>
      </View>
      <Text variant="caption" color={theme.textMuted}>{fmtDuration(track.duration_seconds)}</Text>
    </Pressable>
  );
}

// ── Artist row ─────────────────────────────────────────────────────────
function ArtistItem({ artist, onPress }: { artist: ArtistRow; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surface : 'transparent' }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[styles.coverCircle, { backgroundColor: theme.surface }]}>
        <CoverArt uri={artist.cover_url ?? artist.profiles?.avatar_url} size={56} borderRadius={28} />
      </View>
      <View style={styles.rowInfo}>
        <Text variant="bodyMed" numberOfLines={1}>{artist.stage_name}</Text>
        <Text variant="caption" color={theme.textMuted}>Artist · Following</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

// ── Downloaded track row ───────────────────────────────────────────────
function DownloadedTrackItem({
  track,
  onPress,
  onDelete,
}: {
  track: DownloadedTrack;
  onPress: () => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { paddingHorizontal: 0, marginHorizontal: space[2] }]}>
      <Pressable
        style={({ pressed }) => [
          styles.rowMain,
          { backgroundColor: pressed ? theme.surface : 'transparent' },
        ]}
        onPress={onPress}
        accessibilityRole="button"
      >
        <View style={[styles.coverSq, { backgroundColor: theme.surface }]}>
          <CoverArt uri={track.coverUrl} size={56} borderRadius={radii.md} />
        </View>
        <View style={styles.rowInfo}>
          <Text variant="bodyMed" numberOfLines={1}>{track.title}</Text>
          <Text variant="caption" color={theme.textMuted} numberOfLines={1}>
            {track.artistName}{'  '}
            <Ionicons name="cloud-done-outline" size={11} color={theme.textMuted} />
          </Text>
        </View>
        <Text variant="caption" color={theme.textMuted}>{fmtDuration(track.durationSeconds)}</Text>
      </Pressable>
      <Pressable
        onPress={onDelete}
        hitSlop={12}
        style={styles.menuBtn}
        accessibilityRole="button"
        accessibilityLabel="Delete download"
      >
        <Ionicons name="trash-outline" size={18} color={theme.textMuted} />
      </Pressable>
    </View>
  );
}

// ── Empty state ────────────────────────────────────────────────────────
function EmptyState({ iconName, label }: { iconName: keyof typeof Ionicons.glyphMap; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.surface }]}>
        <Ionicons name={iconName} size={36} color={theme.textMuted} />
      </View>
      <Text variant="bodyMed" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[3] }}>
        {label}
      </Text>
    </View>
  );
}

// ── Skeleton rows ──────────────────────────────────────────────────────
function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={56} height={56} borderRadius={radii.md} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton height={14} width="65%" />
            <Skeleton height={11} width="40%" />
          </View>
        </View>
      ))}
    </>
  );
}

// ── Main ───────────────────────────────────────────────────────────────
export default function LibraryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('Songs');
  const [showCreate, setShowCreate] = useState(false);

  const { data: playlists = [], isLoading: loadingPl, refetch: refetchPl } = useUserPlaylists(user?.id ?? null);
  const { data: likedTracks = [], isLoading: loadingTracks, refetch: refetchTracks } = useLikedTracks(user?.id ?? null);
  const { data: followedArtists = [], isLoading: loadingArtists, refetch: refetchArtists } = useFollowedArtists(user?.id ?? null);
  const deletePlaylist = useDeletePlaylist();

  function handleDeletePlaylist(pl: PlaylistRow) {
    Alert.alert(
      'Delete Playlist',
      `Delete "${pl.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (!user) return;
            deletePlaylist.mutate(
              { playlistId: pl.id, userId: user.id },
              {
                onError: () =>
                  Alert.alert('Error', 'Could not delete playlist. Please try again.'),
              }
            );
          },
        },
      ]
    );
  }

  const rawDownloads = useDownloadsStore((s) => s.tracks);
  const downloadedTracks = useMemo(
    () => [...rawDownloads].sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt)),
    [rawDownloads],
  );
  const removeDownload = useDownloadsStore((s) => s.remove);

  function handleDeleteDownload(track: DownloadedTrack) {
    Alert.alert(
      'Remove Download',
      `Remove "${track.title}" from your downloads?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeDownload(track.id),
        },
      ]
    );
  }

  const setQueue = usePlayerStore((s) => s.setQueue);

  function playDownloaded(startIdx: number) {
    if (!downloadedTracks.length) return;
    const playerTracks = downloadedTracks.map(downloadedToPlayerTrack);
    setQueue(playerTracks, startIdx);
    const t = playerTracks[startIdx];
    if (t?.audioUrl) audioService.load(t.audioUrl).then(() => audioService.play());
    router.push(`/player/${t.id}` as any);
  }

  function playLiked(startIdx: number) {
    if (!likedTracks.length) return;
    setQueue(likedTracks.map(toPlayerTrack), startIdx);
    const t = likedTracks[startIdx];
    if (t?.audio_url) audioService.load(t.audio_url).then(() => audioService.play());
    router.push(`/player/${t.id}` as any);
  }

  const isLoading = filter === 'Playlists' ? loadingPl
    : filter === 'Songs' ? loadingTracks
    : filter === 'Artists' ? loadingArtists
    : false;

  function onRefresh() {
    if (filter === 'Playlists') refetchPl();
    else if (filter === 'Songs') refetchTracks();
    else if (filter === 'Artists') refetchArtists();
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text variant="headline">Your Library</Text>
        {filter === 'Playlists' && user && (
          <Pressable
            style={[styles.newBtn, { backgroundColor: theme.accent }]}
            onPress={() => setShowCreate(true)}
            accessibilityRole="button"
            accessibilityLabel="New playlist"
          >
            <Ionicons name="add" size={16} color={colors.white} />
            <Text variant="captionMed" color={colors.white}> New</Text>
          </Pressable>
        )}
      </View>

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
        <View style={styles.chips}>
          {FILTERS.map((f) => (
            <Chip key={f} label={f} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </View>
      </ScrollView>

      {/* Content */}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={theme.accent} />
        }
      >
        {!user ? (
          <EmptyState iconName="lock-closed-outline" label={'Sign in to see your library'} />
        ) : filter === 'Playlists' ? (
          loadingPl ? <SkeletonRows /> :
          playlists.length === 0 ? (
            <EmptyState
              iconName="musical-notes-outline"
              label={"No playlists yet.\nTap + New to create one."}
            />
          ) : (
            playlists.map((pl) => (
              <PlaylistCard
                key={pl.id}
                pl={pl}
                onPress={() => router.push(`/playlist/${pl.id}` as any)}
                onMenuPress={() => handleDeletePlaylist(pl)}
              />
            ))
          )
        ) : filter === 'Songs' ? (
          loadingTracks ? <SkeletonRows /> :
          likedTracks.length === 0 ? (
            <EmptyState
              iconName="heart-outline"
              label={"No liked songs yet.\nTap ♡ on any track to save it here."}
            />
          ) : (
            <>
              <View style={styles.sectionHeader}>
                <Text variant="subtitle">Liked Songs</Text>
                <Pressable
                  onPress={() => playLiked(0)}
                  style={[styles.playAllBtn, { backgroundColor: theme.accent }]}
                  accessibilityRole="button"
                  accessibilityLabel="Play all liked songs"
                >
                  <Ionicons name="play" size={12} color={colors.white} />
                  <Text variant="captionMed" color={colors.white}> Play all</Text>
                </Pressable>
              </View>
              {likedTracks.map((t, i) => (
                <TrackItem key={t.id} track={t} onPress={() => playLiked(i)} />
              ))}
            </>
          )
        ) : filter === 'Artists' ? (
          loadingArtists ? <SkeletonRows /> :
          followedArtists.length === 0 ? (
            <EmptyState
              iconName="person-outline"
              label={"No followed artists yet.\nTap Follow on an artist's page."}
            />
          ) : (
            followedArtists.map((a) => (
              <ArtistItem
                key={a.id}
                artist={a}
                onPress={() => router.push(`/artist/${a.id}` as any)}
              />
            ))
          )
        ) : (
          // Downloads — offline tracks
          downloadedTracks.length === 0 ? (
            <View style={styles.comingSoonWrap}>
              <View style={[styles.comingSoonIconWrap, { backgroundColor: theme.surface }]}>
                <Ionicons name="cloud-download-outline" size={52} color={theme.accent} />
              </View>
              <Text variant="subtitle" style={{ marginTop: space[5], textAlign: 'center' }}>
                No Downloads Yet
              </Text>
              <Text variant="body" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[2], lineHeight: 22 }}>
                Download songs to listen offline — even without Wi-Fi.
              </Text>
              <Text variant="caption" color={theme.textMuted} style={{ textAlign: 'center', marginTop: space[4], lineHeight: 18 }}>
                Tap ··· on any track and choose Download.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.sectionHeader}>
                <View>
                  <Text variant="subtitle">Downloads</Text>
                  <Text variant="caption" color={theme.textMuted}>
                    {downloadedTracks.length} {downloadedTracks.length === 1 ? 'track' : 'tracks'} · Available offline
                  </Text>
                </View>
                <Pressable
                  onPress={() => playDownloaded(0)}
                  style={[styles.playAllBtn, { backgroundColor: theme.accent }]}
                  accessibilityRole="button"
                  accessibilityLabel="Play all downloads"
                >
                  <Ionicons name="play" size={12} color={colors.white} />
                  <Text variant="captionMed" color={colors.white}> Play all</Text>
                </Pressable>
              </View>
              {downloadedTracks.map((t, i) => (
                <DownloadedTrackItem
                  key={t.id}
                  track={t}
                  onPress={() => playDownloaded(i)}
                  onDelete={() => handleDeleteDownload(t)}
                />
              ))}
            </>
          )
        )}

        <View style={{ height: space[8] }} />
      </ScrollView>

      {/* Create playlist modal */}
      {user && (
        <CreatePlaylistSheet
          visible={showCreate}
          onClose={() => setShowCreate(false)}
          userId={user.id}
        />
      )}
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
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
  },
  filterBar: { paddingHorizontal: space[4], marginBottom: space[3] },
  chips: { flexDirection: 'row', gap: space[2] },
  content: { paddingBottom: space[8] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radii.md,
    marginHorizontal: space[2],
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radii.md,
  },
  menuBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: space[3],
  },
  coverSq: {
    width: 56,
    height: 56,
    borderRadius: radii.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: { flex: 1 },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    paddingHorizontal: space[6],
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    marginBottom: space[2],
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radii.pill,
  },
  comingSoonWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    paddingHorizontal: space[6],
  },
  comingSoonIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingSoonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.pill,
    borderWidth: 1,
    marginTop: space[4],
  },
});

const sheetStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  avoidView: {
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: space[5],
    paddingTop: space[3],
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: space[4],
  },
  sheetTitle: {
    marginBottom: space[4],
  },
  label: {
    marginBottom: space[2],
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: space[4],
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    marginBottom: space[4],
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: space[5],
    gap: space[3],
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
  createBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
