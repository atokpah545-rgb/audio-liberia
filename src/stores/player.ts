import { create } from 'zustand';

export interface Track {
  id: string;
  title: string;
  artistName: string;
  audioUrl: string;
  coverUrl?: string;
  durationSeconds: number;
  waveformPeaks?: number[];
  albumId?: string;
  artistId?: string;
}

interface PlayerStore {
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  isShuffle: boolean;
  repeatMode: 'off' | 'one' | 'all';

  setQueue: (tracks: Track[], startIndex?: number) => void;
  appendToQueue: (track: Track) => void;
  playNext: () => void;
  playPrev: () => void;
  setIsPlaying: (v: boolean) => void;
  setPosition: (ms: number) => void;
  setDuration: (ms: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  clearQueue: () => void;
}

export const usePlayerStore = create<PlayerStore>((set, get) => ({
  queue: [],
  currentIndex: 0,
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  isShuffle: false,
  repeatMode: 'off',

  setQueue: (tracks, startIndex = 0) =>
    set({ queue: tracks, currentIndex: startIndex, positionMs: 0 }),

  appendToQueue: (track) =>
    set((s) => ({ queue: [...s.queue, track] })),

  playNext: () =>
    set((s) => {
      const next = s.currentIndex + 1;
      if (next < s.queue.length) return { currentIndex: next, positionMs: 0 };
      if (s.repeatMode === 'all') return { currentIndex: 0, positionMs: 0 };
      // End of queue, no repeat → stop and reset position
      return { isPlaying: false, positionMs: 0 };
    }),

  playPrev: () =>
    set((s) => {
      if (s.positionMs > 3000) return { positionMs: 0 };
      const prev = s.currentIndex - 1;
      if (prev >= 0) return { currentIndex: prev, positionMs: 0 };
      return {};
    }),

  setIsPlaying: (v) => set({ isPlaying: v }),
  setPosition: (ms) => set({ positionMs: ms }),
  setDuration: (ms) => set({ durationMs: ms }),

  toggleShuffle: () => set((s) => ({ isShuffle: !s.isShuffle })),

  cycleRepeat: () =>
    set((s) => {
      const map: Record<PlayerStore['repeatMode'], PlayerStore['repeatMode']> = {
        off: 'all',
        all: 'one',
        one: 'off',
      };
      return { repeatMode: map[s.repeatMode] };
    }),

  clearQueue: () => set({ queue: [], currentIndex: 0, positionMs: 0, isPlaying: false }),
}));

export const useNowPlaying = () => {
  const queue = usePlayerStore((s) => s.queue);
  const index = usePlayerStore((s) => s.currentIndex);
  return queue[index] ?? null;
};
