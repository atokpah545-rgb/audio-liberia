import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes, type Theme, type ThemeName } from '../design-system/tokens';

const THEME_KEY = '@audio_liberia_theme';

interface ThemeStore {
  themeName: ThemeName;
  theme: Theme;
  setTheme: (name: ThemeName) => void;
  loadTheme: () => Promise<void>;
}

export const useThemeStore = create<ThemeStore>((set) => ({
  themeName: 'warm',
  theme: themes.warm,
  setTheme: (name) => {
    set({ themeName: name, theme: themes[name] });
    AsyncStorage.setItem(THEME_KEY, name).catch(() => {});
  },
  loadTheme: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_KEY);
      if (saved && saved in themes) {
        const name = saved as ThemeName;
        set({ themeName: name, theme: themes[name] });
      }
    } catch {}
  },
}));
