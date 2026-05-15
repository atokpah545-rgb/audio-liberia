export const colors = {
  paper:     '#FBF6EC',
  cream:     '#F5EBD9',
  ink:       '#1A0F0A',
  ink2:      '#2A1C13',
  terra:     '#C44C28',
  terraDeep: '#8E2F18',
  hibiscus:  '#D63D6E',
  gold:      '#E8B547',
  goldDeep:  '#B8862A',
  forest:    '#2D5444',
  mud:       '#6B4A2E',
  sand:      '#D9C39A',
  white:     '#FFFFFF',
  black:     '#000000',
  transparent: 'transparent',
} as const;

// ─── Theme definitions ────────────────────────────────────────────────
export type ThemeName = 'warm' | 'night' | 'savanna' | 'ocean';

export interface Theme {
  name: ThemeName;
  bg: string;
  bg2: string;
  surface: string;
  border: string;
  text: string;
  textSub: string;
  textMuted: string;
  accent: string;
  accentDeep: string;
  player: string;
}

export const themes: Record<ThemeName, Theme> = {
  warm: {
    name: 'warm',
    bg:        colors.paper,
    bg2:       colors.cream,
    surface:   '#EDE4D3',
    border:    '#D9C39A',
    text:      colors.ink,
    textSub:   colors.ink2,
    textMuted: colors.mud,
    accent:    colors.terra,
    accentDeep:colors.terraDeep,
    player:    '#C44C28',
  },
  night: {
    name: 'night',
    bg:        '#0E0A07',
    bg2:       '#1A1108',
    surface:   '#231708',
    border:    '#3A2710',
    text:      '#F5EBD9',
    textSub:   '#D9C39A',
    textMuted: '#6B4A2E',
    accent:    colors.terra,
    accentDeep:colors.terraDeep,
    player:    '#1A1108',
  },
  savanna: {
    name: 'savanna',
    bg:        '#FFF8E8',
    bg2:       '#FEF0CC',
    surface:   '#FCE9B5',
    border:    '#E8D080',
    text:      '#2A1C00',
    textSub:   '#5C3D00',
    textMuted: '#9C7020',
    accent:    colors.gold,
    accentDeep:colors.goldDeep,
    player:    '#E8B547',
  },
  ocean: {
    name: 'ocean',
    bg:        '#EBF3F0',
    bg2:       '#D5E8E1',
    surface:   '#C2DDD5',
    border:    '#9CC5BA',
    text:      '#0D2820',
    textSub:   '#1E4035',
    textMuted: '#3D7060',
    accent:    colors.forest,
    accentDeep:'#1D3B2F',
    player:    '#2D5444',
  },
};

export const radii = { sm: 6, md: 10, lg: 14, xl: 18, pill: 999 } as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 32,
  8: 40,
} as const;

export const type = {
  display: 'BricolageGrotesque_700Bold',
  body:    'Inter_400Regular',
  bodyMed: 'Inter_500Medium',
  bodyBold:'Inter_700Bold',
  mono:    'JetBrainsMono_500Medium',
} as const;

export const fontSizes = {
  xs:   11,
  sm:   13,
  md:   15,
  lg:   17,
  xl:   20,
  '2xl':24,
  '3xl':30,
  '4xl':38,
} as const;

export const lineHeights = {
  tight:  1.15,
  normal: 1.4,
  loose:  1.65,
} as const;
