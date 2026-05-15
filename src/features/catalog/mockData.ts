export interface MockTrack {
  id: string;
  title: string;
  artistName: string;
  artistId: string;
  albumTitle: string;
  coverColor: string;
  coverColor2: string;
  durationSeconds: number;
  genre: string;
  plays: number;
}

export interface MockArtist {
  id: string;
  name: string;
  coverColor: string;
  monthlyListeners: number;
  genre: string;
}

export const MOCK_TRACKS: MockTrack[] = [
  { id: 't1', title: 'Kollie Come Home',      artistName: 'Sundawn Ghana',  artistId: 'a1', albumTitle: 'Return',       coverColor: '#C44C28', coverColor2: '#8E2F18', durationSeconds: 214, genre: 'Hipco',    plays: 48200 },
  { id: 't2', title: 'Salone Vibes',          artistName: 'Aminata Koroma', artistId: 'a2', albumTitle: 'Salone Girl', coverColor: '#D63D6E', coverColor2: '#9B1B45', durationSeconds: 187, genre: 'Afrobeats', plays: 32100 },
  { id: 't3', title: 'Bush Taxi',             artistName: 'Saint Paul River',artistId: 'a3', albumTitle: 'Monrovia',   coverColor: '#2D5444', coverColor2: '#1D3B2F', durationSeconds: 241, genre: 'Gbema',    plays: 21700 },
  { id: 't4', title: 'Golden Shore',          artistName: 'Akosua B.',      artistId: 'a4', albumTitle: 'Accra Gold', coverColor: '#E8B547', coverColor2: '#B8862A', durationSeconds: 198, genre: 'Highlife', plays: 19300 },
  { id: 't5', title: 'Pepper Soup Night',     artistName: 'DJ Warri',       artistId: 'a5', albumTitle: 'Lagos Nite', coverColor: '#6B4A2E', coverColor2: '#3D2010', durationSeconds: 263, genre: 'Afrobeats', plays: 67400 },
  { id: 't6', title: 'Rain on the Zinc',      artistName: 'Sundawn Ghana',  artistId: 'a1', albumTitle: 'Return',       coverColor: '#C44C28', coverColor2: '#8E2F18', durationSeconds: 176, genre: 'Hipco',    plays: 15600 },
  { id: 't7', title: 'Fante Woman',           artistName: 'Akosua B.',      artistId: 'a4', albumTitle: 'Accra Gold', coverColor: '#E8B547', coverColor2: '#B8862A', durationSeconds: 223, genre: 'Highlife', plays: 28900 },
  { id: 't8', title: 'Night Market',          artistName: 'Aminata Koroma', artistId: 'a2', albumTitle: 'Salone Girl', coverColor: '#D63D6E', coverColor2: '#9B1B45', durationSeconds: 195, genre: 'Afrobeats', plays: 11200 },
];

export const MOCK_ARTISTS: MockArtist[] = [
  { id: 'a1', name: 'Sundawn Ghana',   coverColor: '#C44C28', monthlyListeners: 48200, genre: 'Hipco'    },
  { id: 'a2', name: 'Aminata Koroma',  coverColor: '#D63D6E', monthlyListeners: 32100, genre: 'Afrobeats' },
  { id: 'a3', name: 'Saint Paul River',coverColor: '#2D5444', monthlyListeners: 21700, genre: 'Gbema'    },
  { id: 'a4', name: 'Akosua B.',       coverColor: '#E8B547', monthlyListeners: 19300, genre: 'Highlife' },
  { id: 'a5', name: 'DJ Warri',        coverColor: '#6B4A2E', monthlyListeners: 67400, genre: 'Afrobeats' },
];

export const FEATURED = {
  headline: 'Zakun returns\nwith the album\nthat defines a\ngeneration.',
  track: MOCK_TRACKS[0],
  label: 'FEATURED ALBUM',
};

export function fmtPlays(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
