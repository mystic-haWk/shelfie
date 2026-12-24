export type BookFormat = 'epub' | 'mobi' | 'azw3' | 'pdf' | 'fb2' | 'cbz';

export type UiThemeMode = 'system' | 'light' | 'dark';

export type UiScale = 'small' | 'default' | 'large' | 'xlarge';

export type ReaderThemeId = 'auto' | 'paper' | 'sepia' | 'dusk' | 'night' | 'custom';

export type FontFamilyId =
  | 'literata'
  | 'source-serif-4'
  | 'lora'
  | 'atkinson-hyperlegible'
  | 'system-sans';

export type FlowMode = 'paginated' | 'scrolled';

export type PageAnimation = 'slide' | 'none';

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export type TapZonePreset =
  | 'standard'
  | 'left-handed'
  | 'right-next-only'
  | 'menu-only'
  | 'custom';

export type TapZoneAction =
  | 'prev'
  | 'next'
  | 'menu'
  | 'scroll-up'
  | 'scroll-down'
  | 'none';

export interface TapZoneConfig {
  preset: TapZonePreset;
  leftWidth: number; // % (sliders 15..45; right-next-only preset uses 20/20/60)
  rightWidth: number; // %
  leftAction: TapZoneAction;
  centerAction: TapZoneAction;
  rightAction: TapZoneAction;
  swipeEnabled: boolean;
  invertZones: boolean;
  showZonesBriefly: boolean;
  volumeKeysEnabled: boolean;
}

export const TAP_ZONE_ACTION_LABELS: Record<TapZoneAction, string> = {
  prev: 'Previous page',
  next: 'Next page',
  menu: 'Toggle menu',
  'scroll-up': 'Scroll up',
  'scroll-down': 'Scroll down',
  none: 'Do nothing',
};

export const TAP_ZONE_SHORT_LABELS: Record<TapZoneAction, string> = {
  prev: 'Back',
  next: 'Next',
  menu: 'Menu',
  'scroll-up': 'Up',
  'scroll-down': 'Down',
  none: 'None',
};

export const TAP_ZONE_PRESETS: Record<
  Exclude<TapZonePreset, 'custom'>,
  Pick<TapZoneConfig, 'leftWidth' | 'rightWidth' | 'leftAction' | 'centerAction' | 'rightAction'> & {
    label: string;
    description: string;
  }
> = {
  standard: {
    label: 'Default (30 / 40 / 30)',
    description: 'Left goes back, center opens menu, right advances.',
    leftWidth: 30,
    rightWidth: 30,
    leftAction: 'prev',
    centerAction: 'menu',
    rightAction: 'next',
  },
  'left-handed': {
    label: 'Left-handed (mirrored)',
    description: 'Left advances, center opens menu, right goes back.',
    leftWidth: 30,
    rightWidth: 30,
    leftAction: 'next',
    centerAction: 'menu',
    rightAction: 'prev',
  },
  'right-next-only': {
    label: 'Tap right to go next',
    description: 'Left 20% and center 20% toggle menu, right 60% advances.',
    leftWidth: 20,
    rightWidth: 60,
    leftAction: 'menu',
    centerAction: 'menu',
    rightAction: 'next',
  },
  'menu-only': {
    label: 'Menu only',
    description: 'All taps toggle the menu; turn pages by swiping.',
    leftWidth: 30,
    rightWidth: 30,
    leftAction: 'menu',
    centerAction: 'menu',
    rightAction: 'menu',
  },
};

export const DEFAULT_TAP_ZONE_CONFIG: TapZoneConfig = {
  preset: 'standard',
  leftWidth: 30,
  rightWidth: 30,
  leftAction: 'prev',
  centerAction: 'menu',
  rightAction: 'next',
  swipeEnabled: true,
  invertZones: false,
  showZonesBriefly: false,
  volumeKeysEnabled: false,
};

export type LibraryTab = 'reading' | 'all' | 'collections';

export type SortOption = 'recent' | 'title' | 'author' | 'progress';

export type ViewMode = 'grid' | 'list';

export type AppNavTab = 'library' | 'search' | 'settings';

export interface ReaderSettings {
  theme: ReaderThemeId;
  customBg: string;
  customFg: string;
  fontFamily: FontFamilyId;
  fontSize: number; // px, 14–32
  lineHeight: number; // 1.2–2.2
  letterSpacing: number; // em, -0.02–0.15
  paragraphSpacing: number; // em, 0.2–1.8
  marginX: number; // px, 12–48
  justify: boolean;
  hyphenate: boolean;
  flow: FlowMode;
  pageAnimation: PageAnimation;
  brightness: number; // 0.3–1.0 (in-app dim overlay)
  keepScreenOn: boolean;
}

export interface BookRecord {
  id: string;
  hash: string;
  title: string;
  author: string;
  format: BookFormat;
  mimeType: string;
  fileName: string;
  fileSize: number;
  addedAt: number;
  lastOpenedAt: number;
  progress: number; // 0..1
  locator: string | null; // CFI for foliate, page number string for PDF
  currentLabel: string; // e.g. "Chapter 3" or "Page 14 of 240"
  isFinished: boolean;
  isFixedLayout: boolean;
  collectionIds: string[];
  hasCover: boolean;
  pageCount?: number;
  language?: string;
  paletteSeed: number;
}

export interface BookBlobRecord {
  id: string;
  blob: Blob;
}

export interface BookImageRecord {
  id: string;
  blob: Blob;
}

export interface BookmarkRecord {
  id: string;
  bookId: string;
  locator: string;
  label: string;
  progress: number;
  createdAt: number;
}

export interface HighlightRecord {
  id: string;
  bookId: string;
  locator: string; // CFI or "pdf:page:start:end"
  page?: number;
  text: string;
  note: string;
  color: HighlightColor;
  createdAt: number;
}

export interface CollectionRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface TocItem {
  id: string;
  label: string;
  href: string;
  level: number;
  subitems?: TocItem[];
}

export interface SearchResultItem {
  id: string;
  locator: string;
  chapterLabel: string;
  excerpt: string;
  match?: string;
  page?: number;
}

export interface SelectionPayload {
  text: string;
  locator: string;
  page?: number;
  rect?: { x: number; y: number; width: number; height: number };
  existingHighlightId?: string;
}

export interface ProgressPayload {
  progress: number; // 0..1
  locator: string | null;
  label: string;
  chapterHref?: string;
  isFixedLayout?: boolean;
  pageCount?: number;
}

export interface ReaderThemeColors {
  id: ReaderThemeId;
  label: string;
  bg: string;
  fg: string;
  muted: string;
  hairline: string;
  isDark: boolean;
}

export const READER_THEMES: Record<
  Exclude<ReaderThemeId, 'auto' | 'custom'>,
  ReaderThemeColors
> = {
  paper: {
    id: 'paper',
    label: 'Paper',
    bg: '#FAF7F2',
    fg: '#1F1B16',
    muted: '#6B645B',
    hairline: '#E6DFD3',
    isDark: false,
  },
  sepia: {
    id: 'sepia',
    label: 'Sepia',
    bg: '#F3EBD8',
    fg: '#3B2E1E',
    muted: '#776249',
    hairline: '#DDD0B4',
    isDark: false,
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    bg: '#22201E',
    fg: '#DFD8CC',
    muted: '#9C9488',
    hairline: '#36322D',
    isDark: true,
  },
  night: {
    id: 'night',
    label: 'Night',
    bg: '#000000',
    fg: '#C8C2B8',
    muted: '#8A847B',
    hairline: '#1F1D1A',
    isDark: true,
  },
};

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; fill: string; swatch: string; border: string }
> = {
  amber: {
    label: 'Amber',
    fill: '#F0B65E',
    swatch: '#E5A33E',
    border: '#C47D1D',
  },
  sage: {
    label: 'Sage',
    fill: '#8EBC9A',
    swatch: '#6FA37D',
    border: '#4E7D5B',
  },
  sky: {
    label: 'Sky',
    fill: '#8BB4D9',
    swatch: '#6A9BC7',
    border: '#46749E',
  },
  rose: {
    label: 'Rose',
    fill: '#DF9EA0',
    swatch: '#CB7D80',
    border: '#9E5255',
  },
};

export const READING_FONT_ORDER: FontFamilyId[] = [
  'literata',
  'source-serif-4',
  'lora',
  'atkinson-hyperlegible',
  'system-sans',
];

export const FONT_STACKS: Record<FontFamilyId, { label: string; css: string }> = {
  literata: {
    label: 'Literata',
    css: '"Literata", Georgia, serif',
  },
  'source-serif-4': {
    label: 'Source Serif 4',
    css: '"Source Serif 4", Georgia, serif',
  },
  lora: {
    label: 'Lora',
    css: '"Lora", Georgia, serif',
  },
  'atkinson-hyperlegible': {
    label: 'Atkinson Hyperlegible',
    css: '"Atkinson Hyperlegible", system-ui, sans-serif',
  },
  'system-sans': {
    label: 'System Sans',
    css: 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif',
  },
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'auto',
  customBg: '#FAF7F2',
  customFg: '#1F1B16',
  fontFamily: 'literata',
  fontSize: 16,
  lineHeight: 1.6,
  letterSpacing: 0,
  paragraphSpacing: 0.75,
  marginX: 20,
  justify: true,
  hyphenate: true,
  flow: 'paginated',
  pageAnimation: 'slide',
  brightness: 1,
  keepScreenOn: false,
};

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings?: Partial<ReaderSettings>;
  uiTheme?: UiThemeMode;
  tapZone?: TapZonePreset;
  liteMode?: boolean;
  collections: CollectionRecord[];
  books: Array<Omit<BookRecord, 'hasCover'>>;
  bookmarks: BookmarkRecord[];
  highlights: HighlightRecord[];
}
