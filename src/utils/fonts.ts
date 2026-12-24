import type { FontFamilyId } from '../types';

const READING_FONT_URLS: Record<Exclude<FontFamilyId, 'system-sans'>, string> = {
  literata:
    'https://fonts.googleapis.com/css2?family=Literata:ital,wght@0,400;0,500;0,700;1,400;1,500;1,700&display=swap&subset=latin',
  'source-serif-4':
    'https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,400;0,500;0,700;1,400&display=swap&subset=latin',
  lora:
    'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,700;1,400&display=swap&subset=latin',
  'atkinson-hyperlegible':
    'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap&subset=latin',
};

const REMOTE_FONT_IDS = Object.keys(READING_FONT_URLS) as Array<
  Exclude<FontFamilyId, 'system-sans'>
>;

/**
 * Lazily injects a reading font stylesheet into the given Document (defaults
 * to the main window document, and also accepts foliate-js chapter iframe docs).
 */
export function loadReadingFont(
  fontId: FontFamilyId,
  targetDoc: Document = document
): void {
  if (fontId === 'system-sans') return;
  const href = READING_FONT_URLS[fontId];
  if (!href || !targetDoc?.head) return;
  const selector = `link[data-shelfie-font="${fontId}"]`;
  if (targetDoc.head.querySelector(selector)) return;

  try {
    const link = targetDoc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-shelfie-font', fontId);
    targetDoc.head.appendChild(link);
  } catch {
    // Ignore restricted/opaque document errors
  }
}

/**
 * Loads all selectable reading fonts so the Appearance sheet and Settings
 * font picker can preview each font's own name accurately.
 */
export function loadAllReadingFonts(targetDoc: Document = document): void {
  for (const id of REMOTE_FONT_IDS) {
    loadReadingFont(id, targetDoc);
  }
}
