import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePlayerStore } from '../stores/player';
import { supabase } from './supabase';
import { queryClient } from './queryClient';

const QUEUE_KEY = '@audio_liberia_queue';
const POSITION_KEY = '@audio_liberia_position';
const PLAY_LOG_THRESHOLD_MS = 30_000;

class AudioService {
  private player: AudioPlayer | null = null;
  private currentUrl: string | null = null;
  private statusSub: { remove: () => void } | null = null;
  // Play-logging: reset when a new track loads, fire once per track after 30s
  private playLogTrackId: string | null = null;
  private playLogged = false;

  async configure() {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    });
  }

  async load(url: string, startMs = 0) {
    const store = usePlayerStore.getState();

    if (this.currentUrl === url && this.player) {
      await this.player.seekTo(startMs / 1000);
      return;
    }

    this.unload();

    this.player = createAudioPlayer({ uri: url }, 500);
    this.currentUrl = url;
    this.playLogged = false;
    store.setDuration(0);

    this.statusSub = this.player.addListener('playbackStatusUpdate', (status) => {
      const s = status as any;
      // Always read fresh state — the `store` snapshot captured at load() time
      // has stale values for repeatMode, queue, currentIndex etc.
      const current = usePlayerStore.getState();

      const posMs = Math.round((s.currentTime ?? 0) * 1000);
      current.setPosition(posMs);

      const dur = (s.duration ?? 0) * 1000;
      if (dur > 0) current.setDuration(Math.round(dur));

      // ── Play logging (works regardless of whether player screen is open) ──
      const trackId = current.queue[current.currentIndex]?.id ?? null;
      if (trackId !== this.playLogTrackId) {
        // Track changed — reset so the new track gets its own play logged
        this.playLogTrackId = trackId;
        this.playLogged = false;
      }
      if (trackId && !this.playLogged && posMs >= PLAY_LOG_THRESHOLD_MS) {
        this.playLogged = true;
        this.logPlay(trackId, posMs);
      }
      // ──────────────────────────────────────────────────────────────────────

      if (s.didJustFinish) {
        const { repeatMode, queue, currentIndex } = current;
        if (repeatMode === 'one') {
          this.seekTo(0);
          this.play();
        } else {
          const isLastTrack = currentIndex + 1 >= queue.length;
          const willStop = isLastTrack && repeatMode !== 'all';
          current.playNext();

          if (!willStop) {
            // Auto-advance: load and play next track even when player screen is closed
            const next = usePlayerStore.getState();
            const nextTrack = next.queue[next.currentIndex];
            if (nextTrack) {
              this.load(nextTrack.audioUrl).then(() => this.play());
            }
          } else {
            // End of queue, no repeat — stop audio and reset to start
            if (this.player) {
              this.player.pause();
              this.player.seekTo(0);
            }
          }
        }
      }
    });

    if (startMs > 0) {
      await this.player.seekTo(startMs / 1000);
    }
  }

  play() {
    if (!this.player) return;
    this.player.play();
    usePlayerStore.getState().setIsPlaying(true);
  }

  pause() {
    if (!this.player) return;
    this.player.pause();
    usePlayerStore.getState().setIsPlaying(false);
  }

  togglePlay() {
    const { isPlaying } = usePlayerStore.getState();
    if (isPlaying) this.pause();
    else this.play();
  }

  async seekTo(ms: number) {
    if (!this.player) return;
    await this.player.seekTo(ms / 1000);
    usePlayerStore.getState().setPosition(ms);
  }

  getCurrentUrl() { return this.currentUrl; }

  unload() {
    this.statusSub?.remove();
    this.statusSub = null;
    // expo-audio players are released by the GC; just null our reference
    this.player = null;
    this.currentUrl = null;
  }

  private async logPlay(trackId: string, positionMs: number) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from('plays').insert({
        profile_id: user.id,
        track_id: trackId,
        duration_ms: positionMs,
      } as any);
      // Immediately invalidate analytics so Studio shows updated counts
      queryClient.invalidateQueries({ queryKey: ['artist-stats'] });
      queryClient.invalidateQueries({ queryKey: ['plays-chart'] });
      queryClient.invalidateQueries({ queryKey: ['top-tracks'] });
      queryClient.invalidateQueries({ queryKey: ['earnings'] });
    } catch {
      // best-effort — never crash the player over analytics
    }
  }

  async persistQueue() {
    const { queue, currentIndex, positionMs } = usePlayerStore.getState();
    await AsyncStorage.multiSet([
      [QUEUE_KEY, JSON.stringify({ queue, currentIndex })],
      [POSITION_KEY, String(positionMs)],
    ]);
  }

  async restoreQueue() {
    try {
      const [[, queueData], [, posData]] = await AsyncStorage.multiGet([
        QUEUE_KEY,
        POSITION_KEY,
      ]);
      if (queueData) {
        const { queue, currentIndex } = JSON.parse(queueData);
        usePlayerStore.getState().setQueue(queue, currentIndex);
      }
      return posData ? parseInt(posData, 10) : 0;
    } catch {
      return 0;
    }
  }
}

export const audioService = new AudioService();
