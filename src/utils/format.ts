import type { BookFormat, ReaderSettings, ReaderThemeColors } from '../types';
import { READER_THEMES } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 100) return `${mb.toFixed(1)} MB`;
  return `${mb.toFixed(0)} MB`;
}

export function formatPercent(progress: number): string {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return `${Math.round(clamped * 100)}%`;
}

export function formatRelativeDate(timestamp: number): string {
  if (!timestamp) return '';
  const diff = Date.now() - timestamp;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatLabel(format: BookFormat): string {
  return format.toUpperCase();
}

export function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim() || 'Untitled Book';
}

export function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Bookish muted editorial gradients for covers without embedded artwork
const COVER_PALETTES: Array<{ from: string; to: string; ink: string; accent: string }> = [
  { from: '#4D3F35', to: '#2F2620', ink: '#F5EFE6', accent: '#D8A373' },
  { from: '#364A42', to: '#1F2C27', ink: '#EFF3F0', accent: '#A8C3B4' },
  { from: '#3F4554', to: '#242936', ink: '#EEF0F4', accent: '#A9B6CF' },
  { from: '#694035', to: '#3F241D', ink: '#F7EFEA', accent: '#E2AC95' },
  { from: '#5A4D36', to: '#352C1F', ink: '#F6F1E6', accent: '#DBC38C' },
  { from: '#4B3E4B', to: '#2B222B', ink: '#F3EEF3', accent: '#C8AAC8' },
  { from: '#3C4D52', to: '#222D30', ink: '#EDF2F3', accent: '#9FC0C9' },
  { from: '#5D4438', to: '#37261E', ink: '#F6EFE9', accent: '#DDA888' },
];

export function getCoverPalette(seed: number) {
  return COVER_PALETTES[Math.abs(seed) % COVER_PALETTES.length];
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0.5;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function resolveReaderTheme(
  settings: ReaderSettings,
  options?: { appIsDark?: boolean; amoledDark?: boolean }
): ReaderThemeColors {
  if (settings.theme === 'auto') {
    const appIsDark =
      options?.appIsDark ??
      (typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : false);
    const amoledDark = options?.amoledDark ?? true;
    if (!appIsDark) {
      return READER_THEMES.paper;
    }
    return amoledDark ? READER_THEMES.night : READER_THEMES.dusk;
  }
  if (settings.theme === 'custom') {
    const isDark = hexLuminance(settings.customBg) < 0.35;
    return {
      id: 'custom',
      label: 'Custom',
      bg: settings.customBg,
      fg: settings.customFg,
      muted: isDark ? 'rgba(235,230,220,0.68)' : 'rgba(35,30,24,0.62)',
      hairline: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)',
      isDark,
    };
  }
  return READER_THEMES[settings.theme];
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isSupportedExtension(name: string): BookFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.epub')) return 'epub';
  if (lower.endsWith('.mobi')) return 'mobi';
  if (lower.endsWith('.azw3') || lower.endsWith('.azw')) return 'azw3';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.fb2') || lower.endsWith('.fb2.zip') || lower.endsWith('.fbz')) return 'fb2';
  if (lower.endsWith('.cbz')) return 'cbz';
  return null;
}

export function inferFormatFromMime(mime: string): BookFormat | null {
  const m = mime.toLowerCase();
  if (m.includes('epub')) return 'epub';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('comicbook')) return 'cbz';
  if (m.includes('fictionbook')) return 'fb2';
  if (m.includes('mobipocket')) return 'mobi';
  if (m.includes('kindle')) return 'azw3';
  return null;
}
