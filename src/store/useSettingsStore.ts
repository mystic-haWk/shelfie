import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  DEFAULT_READER_SETTINGS,
  type ReaderSettings,
  type SortOption,
  type TapZonePreset,
  type UiThemeMode,
  type ViewMode,
} from '../types';

function detectDefaultLiteMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;
    return Boolean(reducedMotion || lowMem);
  } catch {
    return false;
  }
}

// Debounced localStorage adapter so slider drags never hammer synchronous storage
let writeTimer: number | null = null;
let pendingKey: string | null = null;
let pendingValue: string | null = null;

function flushPendingWrite() {
  if (writeTimer !== null) {
    window.clearTimeout(writeTimer);
    writeTimer = null;
  }
  if (pendingKey !== null && pendingValue !== null) {
    try {
      window.localStorage.setItem(pendingKey, pendingValue);
    } catch {
      // Ignore quota / sandbox errors cleanly
    }
    pendingKey = null;
    pendingValue = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendingWrite);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingWrite();
  });
}

const debouncedStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    pendingKey = name;
    pendingValue = value;
    if (writeTimer !== null) window.clearTimeout(writeTimer);
    writeTimer = window.setTimeout(flushPendingWrite, 280);
  },
  removeItem: (name) => {
    try {
      if (writeTimer !== null) {
        window.clearTimeout(writeTimer);
        writeTimer = null;
      }
      pendingKey = null;
      pendingValue = null;
      window.localStorage.removeItem(name);
    } catch {
      // Ignore sandbox restrictions
    }
  },
};

interface SettingsState {
  uiTheme: UiThemeMode;
  tapZone: TapZonePreset;
  liteMode: boolean;
  viewMode: ViewMode;
  sortBy: SortOption;
  readerSettings: ReaderSettings;

  setUiTheme: (theme: UiThemeMode) => void;
  setTapZone: (preset: TapZonePreset) => void;
  setLiteMode: (enabled: boolean) => void;
  setViewMode: (mode: ViewMode) => void;
  setSortBy: (sort: SortOption) => void;
  updateReaderSettings: (patch: Partial<ReaderSettings>) => void;
  resetReaderSettings: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      uiTheme: 'system',
      tapZone: 'standard',
      liteMode: detectDefaultLiteMode(),
      viewMode: 'grid',
      sortBy: 'recent',
      readerSettings: { ...DEFAULT_READER_SETTINGS },

      setUiTheme: (uiTheme) => set({ uiTheme }),
      setTapZone: (tapZone) => set({ tapZone }),
      setLiteMode: (liteMode) => set({ liteMode }),
      setViewMode: (viewMode) => set({ viewMode }),
      setSortBy: (sortBy) => set({ sortBy }),
      updateReaderSettings: (patch) =>
        set((state) => ({
          readerSettings: { ...state.readerSettings, ...patch },
        })),
      resetReaderSettings: () =>
        set({ readerSettings: { ...DEFAULT_READER_SETTINGS } }),
    }),
    {
      name: 'shelfie-settings-v1',
      storage: createJSONStorage(() => debouncedStorage),
      version: 2,
      migrate: (persistedState: unknown) => {
        const state = (persistedState ?? {}) as Partial<SettingsState>;
        const legacyFont = state.readerSettings?.fontFamily as string | undefined;
        const validFonts = new Set([
          'literata',
          'source-serif-4',
          'lora',
          'atkinson-hyperlegible',
          'system-sans',
        ]);
        if (state.readerSettings && legacyFont && !validFonts.has(legacyFont)) {
          const mapped = legacyFont === 'serif' ? 'literata' : 'system-sans';
          state.readerSettings = { ...state.readerSettings, fontFamily: mapped };
        }
        return state as SettingsState;
      },
    }
  )
);
