import { findBookByHash, saveImportedBook } from '../db/database';
import type { BookFormat, BookRecord } from '../types';
import {
  cleanFileTitle,
  createId,
  hashStringSeed,
  inferFormatFromMime,
  isSupportedExtension,
} from '../utils/format';
import { computeFileHash } from '../utils/hash';
import { extractFoliateMetadata } from './foliateEngine';
import { extractPdfMetadata } from './pdfEngine';

export interface ImportError {
  fileName: string;
  reason: string;
}

export interface ImportResult {
  imported: BookRecord[];
  duplicates: string[];
  errors: ImportError[];
}

export const SUPPORTED_EXTENSIONS = ['.epub', '.mobi', '.azw3', '.azw', '.pdf', '.fb2', '.fbz', '.cbz'];
export const ACCEPT_ATTRIBUTE =
  '.epub,.mobi,.azw3,.azw,.pdf,.fb2,.fbz,.cbz,application/epub+zip,application/pdf,application/x-fictionbook+xml,application/vnd.comicbook+zip';

export function resolveBookFormat(file: { name: string; type?: string }): BookFormat | null {
  return isSupportedExtension(file.name) ?? (file.type ? inferFormatFromMime(file.type) : null);
}

/**
 * Generates a compact thumbnail (~300px wide, WebP preferred with JPEG fallback)
 * so the library only decodes small images and stays snappy on budget phones.
 */
async function generateThumbnail(sourceBlob: Blob, targetWidth = 300): Promise<Blob | null> {
  try {
    let drawable: ImageBitmap | HTMLImageElement;
    let width = 0;
    let height = 0;
    let cleanup: () => void = () => {};

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(sourceBlob);
      drawable = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => bitmap.close();
    } else {
      const url = URL.createObjectURL(sourceBlob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = url;
      });
      drawable = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      cleanup = () => URL.revokeObjectURL(url);
    }

    try {
      if (width <= 0 || height <= 0) return null;
      const scale = Math.min(1, targetWidth / width);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(drawable, 0, 0, w, h);

      let out = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.78)
      );
      if (!out || out.type !== 'image/webp') {
        out = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.78)
        );
      }
      canvas.width = 0;
      canvas.height = 0;
      return out;
    } finally {
      cleanup();
    }
  } catch {
    return null;
  }
}

async function yieldToMainThread(): Promise<void> {
  await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

export async function importBookFiles(
  files: FileList | File[],
  onProgress?: (current: number, total: number, fileName: string) => void
): Promise<ImportResult> {
  const list = Array.from(files);
  const imported: BookRecord[] = [];
  const duplicates: string[] = [];
  const errors: ImportError[] = [];

  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    onProgress?.(i + 1, list.length, file.name);
    await yieldToMainThread();

    try {
      if (!file || file.size === 0) {
        errors.push({ fileName: file?.name ?? 'Unknown file', reason: 'The file is empty.' });
        continue;
      }

      const format = resolveBookFormat(file);
      if (!format) {
        errors.push({
          fileName: file.name,
          reason: 'Unsupported format. Use EPUB, MOBI, AZW3, FB2, CBZ, or PDF.',
        });
        continue;
      }

      const hash = await computeFileHash(file);
      const duplicate = await findBookByHash(hash);
      if (duplicate) {
        duplicates.push(duplicate.title || file.name);
        continue;
      }

      let title = cleanFileTitle(file.name);
      let author = 'Unknown Author';
      let language: string | undefined;
      let isFixedLayout = format === 'cbz';
      let pageCount: number | undefined;
      let coverBlob: Blob | null = null;

      if (format === 'pdf') {
        const meta = await extractPdfMetadata(file);
        title = meta.title;
        author = meta.author;
        pageCount = meta.pageCount;
        coverBlob = meta.coverBlob;
      } else {
        const meta = await extractFoliateMetadata(file, format);
        title = meta.title;
        author = meta.author;
        language = meta.language;
        isFixedLayout = meta.isFixedLayout;
        coverBlob = meta.coverBlob;
      }

      const thumbnailBlob = coverBlob ? await generateThumbnail(coverBlob, 300) : null;
      const now = Date.now();
      const record: BookRecord = {
        id: createId(),
        hash,
        title,
        author,
        format,
        mimeType: file.type || (format === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
        fileName: file.name,
        fileSize: file.size,
        addedAt: now,
        lastOpenedAt: 0,
        progress: 0,
        locator: null,
        currentLabel: pageCount ? `Page 1 of ${pageCount}` : 'Not started',
        isFinished: false,
        isFixedLayout,
        collectionIds: [],
        hasCover: Boolean(thumbnailBlob || coverBlob),
        pageCount,
        language,
        paletteSeed: hashStringSeed(`${title}:${author}:${hash.slice(0, 8)}`),
      };

      await saveImportedBook({
        record,
        fileBlob: file,
        coverBlob,
        thumbnailBlob: thumbnailBlob ?? coverBlob,
      });
      imported.push(record);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read this file.';
      errors.push({ fileName: file.name, reason: msg });
    }
  }

  return { imported, duplicates, errors };
}
