import { create } from 'zustand';
import {
  getDownloads,
  downloadTrack,
  deleteDownload,
  type DownloadedTrack,
  type DownloadInput,
} from '../lib/downloads';
import type { Track } from './player';

interface DownloadsState {
  tracks: DownloadedTrack[];
  progress: Record<string, number>;
  active: Record<string, boolean>;

  load: () => Promise<void>;
  download: (input: DownloadInput) => Promise<void>;
  remove: (trackId: string) => Promise<void>;
  isDownloaded: (trackId: string) => boolean;
}

export const useDownloadsStore = create<DownloadsState>((set, get) => ({
  tracks: [],
  progress: {},
  active: {},

  load: async () => {
    const tracks = await getDownloads();
    set({ tracks });
  },

  download: async (input) => {
    if (get().active[input.id]) return;
    set((s) => ({
      active: { ...s.active, [input.id]: true },
      progress: { ...s.progress, [input.id]: 0 },
    }));
    try {
      const entry = await downloadTrack(input, (ratio) => {
        set((s) => ({ progress: { ...s.progress, [input.id]: ratio } }));
      });
      set((s) => ({
        tracks: [...s.tracks.filter((t) => t.id !== input.id), entry],
        active: { ...s.active, [input.id]: false },
        progress: { ...s.progress, [input.id]: 1 },
      }));
    } catch (err) {
      set((s) => ({
        active: { ...s.active, [input.id]: false },
        progress: { ...s.progress, [input.id]: 0 },
      }));
      throw err;
    }
  },

  remove: async (trackId) => {
    await deleteDownload(trackId);
    set((s) => ({ tracks: s.tracks.filter((t) => t.id !== trackId) }));
  },

  isDownloaded: (trackId) => get().tracks.some((t) => t.id === trackId),
}));

export function downloadedToPlayerTrack(d: DownloadedTrack): Track {
  return {
    id: d.id,
    title: d.title,
    artistName: d.artistName,
    audioUrl: d.localAudioPath,
    coverUrl: d.coverUrl ?? undefined,
    durationSeconds: d.durationSeconds,
    artistId: d.artistId,
    albumId: d.albumId,
  };
}
