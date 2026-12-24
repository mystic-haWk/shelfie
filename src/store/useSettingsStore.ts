import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  DEFAULT_READER_SETTINGS,
  DEFAULT_TAP_ZONE_CONFIG,
  TAP_ZONE_PRESETS,
  type ReaderSettings,
  type SortOption,
  type TapZoneConfig,
  type TapZonePreset,
  type UiScale,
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

function buildConfigForPreset(
  preset: Exclude<TapZonePreset, 'custom'>,
  base: TapZoneConfig
): TapZoneConfig {
  const def = TAP_ZONE_PRESETS[preset];
  return {
    ...base,
    preset,
    leftWidth: def.leftWidth,
    rightWidth: def.rightWidth,
    leftAction: def.leftAction,
    centerAction: def.centerAction,
    rightAction: def.rightAction,
  };
}

interface SettingsState {
  uiTheme: UiThemeMode;
  uiScale: UiScale;
  amoledDark: boolean;
  tapZone: TapZonePreset;
  tapZoneConfig: TapZoneConfig;
  hasSeenTapZoneHint: boolean;
  liteMode: boolean;
  viewMode: ViewMode;
  sortBy: SortOption;
  readerSettings: ReaderSettings;

  setUiTheme: (theme: UiThemeMode) => void;
  setUiScale: (scale: UiScale) => void;
  setAmoledDark: (enabled: boolean) => void;
  setTapZone: (preset: TapZonePreset) => void;
  applyTapZonePreset: (preset: Exclude<TapZonePreset, 'custom'>) => void;
  updateTapZoneConfig: (patch: Partial<TapZoneConfig>) => void;
  resetTapZoneConfig: () => void;
  markTapZoneHintSeen: () => void;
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
      uiScale: 'default',
      amoledDark: true,
      tapZone: 'standard',
      tapZoneConfig: { ...DEFAULT_TAP_ZONE_CONFIG },
      hasSeenTapZoneHint: false,
      liteMode: detectDefaultLiteMode(),
      viewMode: 'grid',
      sortBy: 'recent',
      readerSettings: { ...DEFAULT_READER_SETTINGS },

      setUiTheme: (uiTheme) => set({ uiTheme }),
      setUiScale: (uiScale) => set({ uiScale }),
      setAmoledDark: (amoledDark) => set({ amoledDark }),
      setTapZone: (tapZone) =>
        set((state) => {
          if (tapZone === 'custom') {
            return { tapZone, tapZoneConfig: { ...state.tapZoneConfig, preset: 'custom' } };
          }
          return {
            tapZone,
            tapZoneConfig: buildConfigForPreset(tapZone, state.tapZoneConfig),
          };
        }),
      applyTapZonePreset: (preset) =>
        set((state) => ({
          tapZone: preset,
          tapZoneConfig: buildConfigForPreset(preset, state.tapZoneConfig),
        })),
      updateTapZoneConfig: (patch) =>
        set((state) => {
          const next: TapZoneConfig = { ...state.tapZoneConfig, ...patch };
          return {
            tapZone: next.preset,
            tapZoneConfig: next,
          };
        }),
      resetTapZoneConfig: () =>
        set({
          tapZone: 'standard',
          tapZoneConfig: { ...DEFAULT_TAP_ZONE_CONFIG },
        }),
      markTapZoneHintSeen: () => set({ hasSeenTapZoneHint: true }),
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
      version: 4,
      migrate: (persistedState: unknown, version: number) => {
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
        if (typeof state.amoledDark !== 'boolean') {
          state.amoledDark = true;
        }
        const validScales = new Set(['small', 'default', 'large', 'xlarge']);
        if (!state.uiScale || !validScales.has(state.uiScale)) {
          state.uiScale = 'default';
        }
        // Migrate pre-v4 default 'paper' to 'auto' so books follow the app's dark/light mode.
        // Manual selections made on v4+ (including 'paper') are preserved.
        if (version < 4 && state.readerSettings?.theme === 'paper') {
          state.readerSettings = { ...state.readerSettings, theme: 'auto' };
        }
        if (!state.tapZoneConfig) {
          const preset =
            state.tapZone && state.tapZone !== 'custom' && state.tapZone in TAP_ZONE_PRESETS
              ? (state.tapZone as Exclude<TapZonePreset, 'custom'>)
              : 'standard';
          state.tapZoneConfig = buildConfigForPreset(preset, { ...DEFAULT_TAP_ZONE_CONFIG });
        } else {
          state.tapZoneConfig = { ...DEFAULT_TAP_ZONE_CONFIG, ...state.tapZoneConfig };
        }
        if (typeof state.hasSeenTapZoneHint !== 'boolean') {
          state.hasSeenTapZoneHint = false;
        }
        return state as SettingsState;
      },
    }
  )
);
