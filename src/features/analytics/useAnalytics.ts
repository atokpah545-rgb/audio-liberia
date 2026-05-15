import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

// ─── Types ────────────────────────────────────────────────────────────
export interface ArtistStats {
  totalPlays: number;
  uniqueListeners: number;
  trackCount: number;
  followerCount: number;
}

export interface ChartPoint {
  date: string;
  label: string;
  count: number;
}

export interface TopTrack {
  id: string;
  title: string;
  cover_url: string | null;
  playCount: number;
}

export interface EarningsData {
  total: number;
  unpaid: number;
}

export interface WithdrawalRow {
  id: number;
  amount_lrd: number | null;
  method: 'mtn_momo' | 'orange_money' | 'bank' | null;
  destination: string;
  status: 'pending' | 'paid' | 'failed';
  created_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────
function lastNDayKeys(n: number) {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

function dayLabel(iso: string) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' });
}

function fmtLRD(amount: number) {
  if (amount >= 1_000_000) return `L$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000)     return `L$${(amount / 1_000).toFixed(1)}K`;
  return `L$${amount.toFixed(2)}`;
}

export { fmtLRD };

// ─── Stats ────────────────────────────────────────────────────────────
export function useArtistStats(artistId: string | null) {
  return useQuery({
    queryKey: ['artist-stats', artistId],
    queryFn: async (): Promise<ArtistStats> => {
      if (!artistId) return { totalPlays: 0, uniqueListeners: 0, trackCount: 0, followerCount: 0 };

      const { data: trackRows } = await supabase
        .from('tracks')
        .select('id')
        .eq('artist_id', artistId);
      const trackIds = ((trackRows ?? []) as { id: string }[]).map((t) => t.id);
      const trackCount = trackIds.length;

      const [playsRes, followsRes] = await Promise.all([
        trackIds.length
          ? supabase.from('plays').select('profile_id').in('track_id', trackIds)
          : Promise.resolve({ data: [] }),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('artist_id', artistId),
      ]);

      const playsData = (playsRes as any).data as { profile_id: string | null }[] ?? [];
      const totalPlays = playsData.length;
      const uniqueListeners = new Set(playsData.filter((p) => p.profile_id).map((p) => p.profile_id)).size;
      const followerCount = (followsRes as any).count ?? 0;

      return { totalPlays, uniqueListeners, trackCount, followerCount };
    },
    enabled: !!artistId,
    staleTime: 60_000,
  });
}

// ─── Plays chart (last N days) ────────────────────────────────────────
export function usePlaysChart(artistId: string | null, days = 14) {
  return useQuery({
    queryKey: ['plays-chart', artistId, days],
    queryFn: async (): Promise<ChartPoint[]> => {
      const keys = lastNDayKeys(days);
      const empty = keys.map((d) => ({ date: d, label: dayLabel(d), count: 0 }));
      if (!artistId) return empty;

      const { data: trackRows } = await supabase
        .from('tracks').select('id').eq('artist_id', artistId);
      const trackIds = ((trackRows ?? []) as { id: string }[]).map((t) => t.id);
      if (!trackIds.length) return empty;

      const since = keys[0] + 'T00:00:00.000Z';
      const { data } = await supabase
        .from('plays')
        .select('played_at')
        .in('track_id', trackIds)
        .gte('played_at', since);

      const counts: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
      for (const p of (data ?? []) as { played_at: string }[]) {
        const day = p.played_at.slice(0, 10);
        if (day in counts) counts[day]++;
      }

      return keys.map((d) => ({ date: d, label: dayLabel(d), count: counts[d] }));
    },
    enabled: !!artistId,
    staleTime: 60_000,
  });
}

// ─── Top tracks ───────────────────────────────────────────────────────
export function useTopTracks(artistId: string | null, limit = 5) {
  return useQuery({
    queryKey: ['top-tracks', artistId, limit],
    queryFn: async (): Promise<TopTrack[]> => {
      if (!artistId) return [];

      const { data: trackRows } = await supabase
        .from('tracks')
        .select('id, title, cover_url, albums(cover_url)')
        .eq('artist_id', artistId)
        .eq('status', 'published');
      if (!trackRows?.length) return [];

      const trackIds = (trackRows as any[]).map((t) => t.id as string);
      const { data: playsData } = await supabase
        .from('plays')
        .select('track_id')
        .in('track_id', trackIds);

      const counts: Record<string, number> = {};
      for (const p of (playsData ?? []) as { track_id: string }[]) {
        counts[p.track_id] = (counts[p.track_id] ?? 0) + 1;
      }

      return (trackRows as any[])
        .map((t) => ({
          id: t.id as string,
          title: t.title as string,
          cover_url: (t.cover_url as string | null) ?? (t.albums as any)?.cover_url ?? null,
          playCount: counts[t.id] ?? 0,
        }))
        .sort((a, b) => b.playCount - a.playCount)
        .slice(0, limit);
    },
    enabled: !!artistId,
    staleTime: 60_000,
  });
}

// ─── Listener geography (top countries) ──────────────────────────────
export interface CountryCount { country: string; count: number }

export function useListenerGeo(artistId: string | null) {
  return useQuery({
    queryKey: ['listener-geo', artistId],
    queryFn: async (): Promise<CountryCount[]> => {
      if (!artistId) return [];

      const { data: trackRows } = await supabase
        .from('tracks').select('id').eq('artist_id', artistId);
      const trackIds = ((trackRows ?? []) as { id: string }[]).map((t) => t.id);
      if (!trackIds.length) return [];

      const { data } = await supabase
        .from('plays')
        .select('country')
        .in('track_id', trackIds)
        .not('country', 'is', null);

      const counts: Record<string, number> = {};
      for (const p of (data ?? []) as { country: string }[]) {
        counts[p.country] = (counts[p.country] ?? 0) + 1;
      }
      return Object.entries(counts)
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
    },
    enabled: !!artistId,
    staleTime: 10 * 60_000,
  });
}

// ─── Earnings ─────────────────────────────────────────────────────────
export function useEarnings(artistId: string | null) {
  return useQuery({
    queryKey: ['earnings', artistId],
    queryFn: async (): Promise<EarningsData> => {
      if (!artistId) return { total: 0, unpaid: 0 };
      const { data } = await supabase
        .from('earnings')
        .select('amount_lrd, paid')
        .eq('artist_id', artistId);
      const rows = (data ?? []) as { amount_lrd: number; paid: boolean }[];
      const total = rows.reduce((s, r) => s + Number(r.amount_lrd), 0);
      const unpaid = rows.filter((r) => !r.paid).reduce((s, r) => s + Number(r.amount_lrd), 0);
      return { total, unpaid };
    },
    enabled: !!artistId,
    staleTime: 60_000,
  });
}

// ─── Withdrawals ──────────────────────────────────────────────────────
export function useWithdrawals(artistId: string | null) {
  return useQuery({
    queryKey: ['withdrawals', artistId],
    queryFn: async (): Promise<WithdrawalRow[]> => {
      if (!artistId) return [];
      const { data } = await supabase
        .from('withdrawals')
        .select('id, amount_lrd, method, destination, status, created_at')
        .eq('artist_id', artistId)
        .order('created_at', { ascending: false })
        .limit(10);
      return (data ?? []) as WithdrawalRow[];
    },
    enabled: !!artistId,
    staleTime: 2 * 60_000,
  });
}

export function useRequestWithdrawal(artistId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      amount, method, destination,
    }: { amount: number; method: string; destination: string }) => {
      if (!artistId) throw new Error('No artist ID');
      const { error } = await supabase.from('withdrawals').insert({
        artist_id: artistId,
        amount_lrd: amount,
        method,
        destination,
        status: 'pending',
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['withdrawals', artistId] });
      qc.invalidateQueries({ queryKey: ['earnings', artistId] });
    },
  });
}
