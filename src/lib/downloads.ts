import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  deleteAsync,
  createDownloadResumable,
} from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DOWNLOADS_KEY = '@audio_liberia_downloads_v1';
const DOWNLOADS_DIR = (documentDirectory ?? '') + 'al_downloads/';

export interface DownloadedTrack {
  id: string;
  title: string;
  artistName: string;
  artistId?: string;
  albumId?: string;
  coverUrl: string | null;
  localAudioPath: string;
  durationSeconds: number;
  downloadedAt: string;
}

export interface DownloadInput {
  id: string;
  title: string;
  artistName: string;
  artistId?: string;
  albumId?: string;
  coverUrl?: string | null;
  audioUrl: string;
  durationSeconds: number;
}

async function ensureDir(): Promise<void> {
  const info = await getInfoAsync(DOWNLOADS_DIR);
  if (!info.exists) {
    await makeDirectoryAsync(DOWNLOADS_DIR, { intermediates: true });
  }
}

export async function getDownloads(): Promise<DownloadedTrack[]> {
  try {
    const raw = await AsyncStorage.getItem(DOWNLOADS_KEY);
    return raw ? (JSON.parse(raw) as DownloadedTrack[]) : [];
  } catch {
    return [];
  }
}

async function persistDownloads(tracks: DownloadedTrack[]): Promise<void> {
  await AsyncStorage.setItem(DOWNLOADS_KEY, JSON.stringify(tracks));
}

export async function downloadTrack(
  input: DownloadInput,
  onProgress?: (ratio: number) => void,
): Promise<DownloadedTrack> {
  await ensureDir();
  const localPath = DOWNLOADS_DIR + input.id + '.audio';

  const task = createDownloadResumable(
    input.audioUrl,
    localPath,
    {},
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      if (totalBytesExpectedToWrite > 0) {
        onProgress?.(totalBytesWritten / totalBytesExpectedToWrite);
      }
    },
  );

  const result = await task.downloadAsync();
  if (!result || result.status !== 200) {
    try { await deleteAsync(localPath, { idempotent: true }); } catch {}
    throw new Error('Download failed with status ' + (result?.status ?? 'unknown'));
  }

  const entry: DownloadedTrack = {
    id: input.id,
    title: input.title,
    artistName: input.artistName,
    artistId: input.artistId,
    albumId: input.albumId,
    coverUrl: input.coverUrl ?? null,
    localAudioPath: result.uri,
    durationSeconds: input.durationSeconds,
    downloadedAt: new Date().toISOString(),
  };

  const existing = await getDownloads();
  await persistDownloads([...existing.filter((d) => d.id !== input.id), entry]);
  return entry;
}

export async function deleteDownload(trackId: string): Promise<void> {
  const existing = await getDownloads();
  const entry = existing.find((d) => d.id === trackId);
  if (entry) {
    try { await deleteAsync(entry.localAudioPath, { idempotent: true }); } catch {}
  }
  await persistDownloads(existing.filter((d) => d.id !== trackId));
}
