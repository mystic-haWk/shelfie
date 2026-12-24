import { FONT_STACKS, type BookFormat, type ReaderSettings, type TocItem } from '../types';
import { cleanFileTitle, resolveReaderTheme } from '../utils/format';

// Version-pinned commit of johnfactotum/foliate-js on jsDelivr
const FOLIATE_BASE =
  'https://cdn.jsdelivr.net/gh/johnfactotum/foliate-js@78914aef4466eb960965702401634c2cb348e9b1';

export interface FoliateTOCNode {
  label?: string;
  href?: string;
  subitems?: FoliateTOCNode[];
}

export interface FoliateBook {
  metadata?: {
    title?: string | Record<string, string>;
    author?: unknown;
    language?: string | string[];
  };
  rendition?: {
    layout?: string;
  };
  dir?: string;
  toc?: FoliateTOCNode[];
  sections?: Array<{ id?: string; linear?: string }>;
  getCover?: () => Promise<Blob | null> | Blob | null;
  transformTarget?: EventTarget;
  destroy?: () => void;
}

export interface FoliateOverlayer {
  highlight: (rects: DOMRectList | DOMRect[], opts?: { color?: string }) => SVGElement;
  underline: (rects: DOMRectList | DOMRect[], opts?: { color?: string; width?: number }) => SVGElement;
  outline: (rects: DOMRectList | DOMRect[], opts?: { color?: string; width?: number; radius?: number }) => SVGElement;
}

export interface FoliateRenderer extends HTMLElement {
  setStyles?: (css: string) => void;
  getContents: () => Array<{ doc: Document; index: number; overlayer?: unknown }>;
  next: (distance?: number) => Promise<void>;
  prev: (distance?: number) => Promise<void>;
  goTo: (target: unknown) => Promise<void>;
  destroy?: () => void;
}

export interface FoliateViewElement extends HTMLElement {
  book: FoliateBook;
  renderer: FoliateRenderer;
  isFixedLayout: boolean;
  lastLocation?: {
    cfi?: string;
    fraction?: number;
    tocItem?: { label?: string; href?: string };
    pageItem?: { label?: string };
    location?: { current?: number; total?: number };
    range?: Range;
  };
  open: (book: File | Blob | FoliateBook) => Promise<void>;
  init: (opts: { lastLocation?: string | null; showTextStart?: boolean }) => Promise<void>;
  close: () => void;
  goTo: (target: string | number | { fraction: number }) => Promise<unknown>;
  goToFraction: (fraction: number) => Promise<void>;
  prev: (distance?: number) => Promise<void>;
  next: (distance?: number) => Promise<void>;
  goLeft: () => Promise<void>;
  goRight: () => Promise<void>;
  deselect: () => void;
  getCFI: (index: number, range?: Range) => string;
  addAnnotation: (annotation: { value: string; color?: string; note?: string }, remove?: boolean) => Promise<unknown>;
  deleteAnnotation: (annotation: { value: string }) => Promise<unknown>;
  search: (opts: {
    query: string;
    matchCase?: boolean;
    matchDiacritics?: boolean;
    draw?: unknown;
    drawOptions?: Record<string, unknown>;
  }) => AsyncGenerator<
    | { progress: number }
    | { label?: string; subitems: Array<{ cfi: string; excerpt: { pre?: string; match?: string; post?: string } }> }
    | 'done'
  >;
  clearSearch: () => void;
}

interface FoliateModule {
  makeBook: (file: File | Blob) => Promise<FoliateBook>;
  Overlayer: FoliateOverlayer;
}

let cachedModulePromise: Promise<FoliateModule> | null = null;

export function loadFoliateModule(): Promise<FoliateModule> {
  if (cachedModulePromise) return cachedModulePromise;
  cachedModulePromise = (async () => {
    try {
      const [viewMod, overlayerMod] = await Promise.all([
        import(/* @vite-ignore */ `${FOLIATE_BASE}/view.js`),
        import(/* @vite-ignore */ `${FOLIATE_BASE}/overlayer.js`),
      ]);
      if (typeof viewMod?.makeBook !== 'function') {
        throw new Error('foliate-js view.js did not expose makeBook.');
      }
      return {
        makeBook: viewMod.makeBook as (file: File | Blob) => Promise<FoliateBook>,
        Overlayer: overlayerMod.Overlayer as FoliateOverlayer,
      };
    } catch (err) {
      cachedModulePromise = null;
      throw new Error(
        `Could not load the ebook engine (foliate-js) from jsDelivr. Check your network connection and retry. (${
          err instanceof Error ? err.message : String(err)
        })`
      );
    }
  })();
  return cachedModulePromise;
}

function formatLanguageMap(x: unknown): string {
  if (!x) return '';
  if (typeof x === 'string') return x.trim();
  if (typeof x === 'object') {
    const rec = x as Record<string, unknown>;
    const firstKey = Object.keys(rec)[0];
    if (firstKey && typeof rec[firstKey] === 'string') return rec[firstKey].trim();
  }
  return '';
}

function formatContributor(contributor: unknown): string {
  if (!contributor) return '';
  if (Array.isArray(contributor)) {
    return contributor.map(formatContributor).filter(Boolean).join(', ');
  }
  if (typeof contributor === 'string') return contributor.trim();
  if (typeof contributor === 'object' && contributor !== null) {
    const name = (contributor as { name?: unknown }).name;
    return formatLanguageMap(name);
  }
  return '';
}

export async function extractFoliateMetadata(
  file: File,
  format: BookFormat
): Promise<{
  title: string;
  author: string;
  language?: string;
  isFixedLayout: boolean;
  coverBlob: Blob | null;
}> {
  const { makeBook } = await loadFoliateModule();
  // CBZ files need their extension preserved via File name
  const book = await makeBook(file);
  try {
    const rawTitle = formatLanguageMap(book.metadata?.title);
    const title = rawTitle || cleanFileTitle(file.name);
    const author = formatContributor(book.metadata?.author) || (format === 'cbz' ? 'Comic Archive' : 'Unknown Author');
    const langVal = Array.isArray(book.metadata?.language)
      ? book.metadata?.language[0]
      : book.metadata?.language;
    const isFixedLayout = format === 'cbz' || book.rendition?.layout === 'pre-paginated';

    let coverBlob: Blob | null = null;
    if (typeof book.getCover === 'function') {
      try {
        const result = await book.getCover();
        if (result instanceof Blob && result.size > 0) {
          coverBlob = result;
        }
      } catch {
        coverBlob = null;
      }
    }

    return {
      title,
      author,
      language: typeof langVal === 'string' ? langVal : undefined,
      isFixedLayout,
      coverBlob,
    };
  } finally {
    try {
      book.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function flattenFoliateToc(nodes: FoliateTOCNode[] | undefined, level = 0): TocItem[] {
  if (!Array.isArray(nodes)) return [];
  const items: TocItem[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const label = (node.label ?? '').trim() || `Section ${i + 1}`;
    const href = node.href ?? '';
    const subitems = node.subitems ? flattenFoliateToc(node.subitems, level + 1) : undefined;
    items.push({
      id: `${level}-${i}-${href}`,
      label,
      href,
      level,
      subitems,
    });
  }
  return items;
}

export function buildFoliateCSS(
  settings: ReaderSettings,
  themeOptions?: { appIsDark?: boolean; amoledDark?: boolean }
): string {
  const theme = resolveReaderTheme(settings, themeOptions);
  const fontStack = (FONT_STACKS[settings.fontFamily] ?? FONT_STACKS.literata).css;
  const textAlign = settings.justify ? 'justify' : 'left';
  const hyphens = settings.hyphenate ? 'auto' : 'manual';

  const linkColor =
    theme.id === 'sepia'
      ? '#5E3A1C'
      : theme.id === 'dusk'
        ? '#A9C4E2'
        : theme.id === 'night'
          ? '#9AB8DC'
          : theme.isDark
            ? '#A9C4E2'
            : '#2C4A6E';

  const selectionBg = theme.isDark
    ? 'rgba(154, 184, 220, 0.36)'
    : 'rgba(44, 74, 110, 0.22)';

  const cssFontSize = `${settings.fontSize}px`;

  return `
    @namespace epub "http://www.idpf.org/2007/ops";

    :root, html {
      color-scheme: ${theme.isDark ? 'dark' : 'light'};
      --overlayer-highlight-opacity: ${theme.isDark ? '0.38' : '0.32'};
      --overlayer-highlight-blend-mode: ${theme.isDark ? 'normal' : 'multiply'};
      background: ${theme.bg} !important;
      background-color: ${theme.bg} !important;
      color: ${theme.fg} !important;
      font-size: ${cssFontSize} !important;
    }

    html, body {
      background: ${theme.bg} !important;
      background-color: ${theme.bg} !important;
      color: ${theme.fg} !important;
      font-family: ${fontStack} !important;
      font-size: ${cssFontSize} !important;
      line-height: ${settings.lineHeight} !important;
      letter-spacing: ${settings.letterSpacing}em !important;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    body {
      margin: 0 !important;
      padding: 0 !important;
    }

    html body main,
    html body article,
    html body section,
    html body div,
    html body aside,
    html body header,
    html body footer,
    html body nav,
    html body p,
    html body li,
    html body ul,
    html body ol,
    html body blockquote,
    html body dd,
    html body dt,
    html body dl,
    html body figure,
    html body figcaption,
    html body table,
    html body thead,
    html body tbody,
    html body tfoot,
    html body tr,
    html body td,
    html body th {
      background-color: transparent !important;
      color: ${theme.fg} !important;
      font-size: 1rem !important;
      font-family: ${fontStack} !important;
    }

    html body span,
    html body a,
    html body em,
    html body strong,
    html body b,
    html body i,
    html body u,
    html body s,
    html body cite,
    html body q,
    html body mark,
    html body abbr,
    html body time,
    html body font {
      background-color: transparent !important;
      color: ${theme.fg} !important;
      font-size: inherit !important;
      font-family: ${fontStack} !important;
    }

    html body small,
    html body sub,
    html body sup {
      font-size: 0.78em !important;
    }

    html body p,
    html body li,
    html body blockquote,
    html body dd {
      line-height: ${settings.lineHeight} !important;
      letter-spacing: ${settings.letterSpacing}em !important;
      text-align: ${textAlign};
      -webkit-hyphens: ${hyphens};
      hyphens: ${hyphens};
      -webkit-hyphenate-limit-before: 3;
      -webkit-hyphenate-limit-after: 2;
      -webkit-hyphenate-limit-lines: 2;
      hanging-punctuation: allow-end last;
      widows: 2;
      orphans: 2;
    }

    html body p {
      margin-block-start: 0 !important;
      margin-block-end: ${settings.paragraphSpacing}em !important;
    }

    html body h1,
    html body h2,
    html body h3,
    html body h4,
    html body h5,
    html body h6 {
      color: ${theme.fg} !important;
      background-color: transparent !important;
      font-family: ${fontStack} !important;
      line-height: 1.3 !important;
    }

    html body h1 { font-size: 1.75rem !important; }
    html body h2 { font-size: 1.45rem !important; }
    html body h3 { font-size: 1.25rem !important; }
    html body h4 { font-size: 1.1rem !important; }
    html body h5 { font-size: 1.05rem !important; }
    html body h6 { font-size: 1rem !important; }

    html body a,
    html body a:link,
    html body a:visited,
    html body a:hover,
    html body a:active {
      color: ${linkColor} !important;
      background-color: transparent !important;
      text-decoration: underline;
    }

    ::selection {
      background: ${selectionBg} !important;
      color: ${theme.fg} !important;
    }

    hr {
      border-color: ${theme.hairline} !important;
    }

    [align="left"] { text-align: left; }
    [align="right"] { text-align: right; }
    [align="center"] { text-align: center; }
    [align="justify"] { text-align: justify; }

    html body pre,
    html body code {
      font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace !important;
      font-size: 0.9rem !important;
      white-space: pre-wrap !important;
      background-color: transparent !important;
      color: ${theme.fg} !important;
    }

    img, svg, picture, video, canvas {
      max-width: 100% !important;
      height: auto;
      filter: none !important;
      background-color: transparent !important;
    }

    aside[epub|type~="endnote"],
    aside[epub|type~="footnote"],
    aside[epub|type~="note"],
    aside[epub|type~="rearnote"] {
      display: none;
    }
  `;
}
