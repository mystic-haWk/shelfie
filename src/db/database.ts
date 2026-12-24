import Dexie, { type Table } from 'dexie';
import type {
  BookBlobRecord,
  BookImageRecord,
  BookmarkRecord,
  BookRecord,
  CollectionRecord,
  HighlightRecord,
} from '../types';

class ShelfieDatabase extends Dexie {
  books!: Table<BookRecord, string>;
  blobs!: Table<BookBlobRecord, string>;
  covers!: Table<BookImageRecord, string>;
  thumbnails!: Table<BookImageRecord, string>;
  bookmarks!: Table<BookmarkRecord, string>;
  highlights!: Table<HighlightRecord, string>;
  collections!: Table<CollectionRecord, string>;

  constructor() {
    super('shelfie-db');
    this.version(1).stores({
      books: 'id, hash, title, author, format, lastOpenedAt, addedAt, progress, isFinished',
      blobs: 'id',
      covers: 'id',
      thumbnails: 'id',
      bookmarks: 'id, bookId, createdAt',
      highlights: 'id, bookId, createdAt',
      collections: 'id, name, createdAt',
    });
  }
}

export const db = new ShelfieDatabase();

// Fallback in-memory storage when IndexedDB is unavailable in sandboxed contexts
const mem = {
  books: new Map<string, BookRecord>(),
  blobs: new Map<string, Blob>(),
  covers: new Map<string, Blob>(),
  thumbnails: new Map<string, Blob>(),
  bookmarks: new Map<string, BookmarkRecord>(),
  highlights: new Map<string, HighlightRecord>(),
  collections: new Map<string, CollectionRecord>(),
};

let idbAvailable: boolean | null = null;
let idbErrorMessage: string | null = null;

export async function ensureStorageReady(): Promise<{ ok: boolean; warning: string | null }> {
  if (idbAvailable !== null) {
    return { ok: idbAvailable, warning: idbErrorMessage };
  }
  try {
    await db.open();
    // Smoke test read
    await db.books.count();
    idbAvailable = true;
    idbErrorMessage = null;
    return { ok: true, warning: null };
  } catch (err) {
    idbAvailable = false;
    idbErrorMessage =
      'Local database (IndexedDB) is unavailable in this browser context. Books imported now will only stay in memory until you close this tab.';
    console.warn('Shelfie IndexedDB unavailable, using memory fallback:', err);
    return { ok: false, warning: idbErrorMessage };
  }
}

export function isUsingFallbackStorage(): boolean {
  return idbAvailable === false;
}

export async function listBooks(): Promise<BookRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) return Array.from(mem.books.values());
  return db.books.toArray();
}

export async function getBook(id: string): Promise<BookRecord | undefined> {
  await ensureStorageReady();
  if (!idbAvailable) return mem.books.get(id);
  return db.books.get(id);
}

export async function findBookByHash(hash: string): Promise<BookRecord | undefined> {
  await ensureStorageReady();
  if (!idbAvailable) {
    for (const b of mem.books.values()) {
      if (b.hash === hash) return b;
    }
    return undefined;
  }
  return db.books.where('hash').equals(hash).first();
}

export async function saveImportedBook(params: {
  record: BookRecord;
  fileBlob: Blob;
  coverBlob?: Blob | null;
  thumbnailBlob?: Blob | null;
}): Promise<void> {
  await ensureStorageReady();
  const { record, fileBlob, coverBlob, thumbnailBlob } = params;
  if (!idbAvailable) {
    mem.books.set(record.id, record);
    mem.blobs.set(record.id, fileBlob);
    if (coverBlob) mem.covers.set(record.id, coverBlob);
    if (thumbnailBlob) mem.thumbnails.set(record.id, thumbnailBlob);
    return;
  }
  await db.transaction('rw', [db.books, db.blobs, db.covers, db.thumbnails], async () => {
    await db.books.put(record);
    await db.blobs.put({ id: record.id, blob: fileBlob });
    if (coverBlob) await db.covers.put({ id: record.id, blob: coverBlob });
    if (thumbnailBlob) await db.thumbnails.put({ id: record.id, blob: thumbnailBlob });
  });
}

export async function updateBook(id: string, patch: Partial<BookRecord>): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    const existing = mem.books.get(id);
    if (existing) mem.books.set(id, { ...existing, ...patch });
    return;
  }
  await db.books.update(id, patch);
}

export async function deleteBookAndAssets(id: string): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.books.delete(id);
    mem.blobs.delete(id);
    mem.covers.delete(id);
    mem.thumbnails.delete(id);
    for (const [k, v] of mem.bookmarks.entries()) {
      if (v.bookId === id) mem.bookmarks.delete(k);
    }
    for (const [k, v] of mem.highlights.entries()) {
      if (v.bookId === id) mem.highlights.delete(k);
    }
    return;
  }
  await db.transaction(
    'rw',
    [db.books, db.blobs, db.covers, db.thumbnails, db.bookmarks, db.highlights],
    async () => {
      await db.books.delete(id);
      await db.blobs.delete(id);
      await db.covers.delete(id);
      await db.thumbnails.delete(id);
      await db.bookmarks.where('bookId').equals(id).delete();
      await db.highlights.where('bookId').equals(id).delete();
    }
  );
}

export async function getBookBlob(id: string): Promise<Blob | null> {
  await ensureStorageReady();
  if (!idbAvailable) return mem.blobs.get(id) ?? null;
  const row = await db.blobs.get(id);
  return row?.blob ?? null;
}

export async function getThumbnailBlob(id: string): Promise<Blob | null> {
  await ensureStorageReady();
  if (!idbAvailable) return mem.thumbnails.get(id) ?? null;
  const row = await db.thumbnails.get(id);
  return row?.blob ?? null;
}

export async function getCoverBlob(id: string): Promise<Blob | null> {
  await ensureStorageReady();
  if (!idbAvailable) return mem.covers.get(id) ?? null;
  const row = await db.covers.get(id);
  return row?.blob ?? null;
}

// Bookmarks
export async function listBookmarks(bookId: string): Promise<BookmarkRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) {
    return Array.from(mem.bookmarks.values())
      .filter((b) => b.bookId === bookId)
      .sort((a, b) => a.progress - b.progress);
  }
  const rows = await db.bookmarks.where('bookId').equals(bookId).toArray();
  return rows.sort((a, b) => a.progress - b.progress);
}

export async function saveBookmark(record: BookmarkRecord): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.bookmarks.set(record.id, record);
    return;
  }
  await db.bookmarks.put(record);
}

export async function deleteBookmark(id: string): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.bookmarks.delete(id);
    return;
  }
  await db.bookmarks.delete(id);
}

// Highlights
export async function listHighlights(bookId: string): Promise<HighlightRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) {
    return Array.from(mem.highlights.values())
      .filter((h) => h.bookId === bookId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  const rows = await db.highlights.where('bookId').equals(bookId).toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function listAllHighlights(): Promise<HighlightRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) return Array.from(mem.highlights.values());
  return db.highlights.toArray();
}

export async function listAllBookmarks(): Promise<BookmarkRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) return Array.from(mem.bookmarks.values());
  return db.bookmarks.toArray();
}

export async function saveHighlight(record: HighlightRecord): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.highlights.set(record.id, record);
    return;
  }
  await db.highlights.put(record);
}

export async function deleteHighlight(id: string): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.highlights.delete(id);
    return;
  }
  await db.highlights.delete(id);
}

// Collections
export async function listCollections(): Promise<CollectionRecord[]> {
  await ensureStorageReady();
  if (!idbAvailable) {
    return Array.from(mem.collections.values()).sort((a, b) => a.name.localeCompare(b.name));
  }
  const rows = await db.collections.toArray();
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveCollection(record: CollectionRecord): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.collections.set(record.id, record);
    return;
  }
  await db.collections.put(record);
}

export async function deleteCollection(id: string): Promise<void> {
  await ensureStorageReady();
  if (!idbAvailable) {
    mem.collections.delete(id);
    for (const [bookId, book] of mem.books.entries()) {
      if (book.collectionIds.includes(id)) {
        mem.books.set(bookId, {
          ...book,
          collectionIds: book.collectionIds.filter((c) => c !== id),
        });
      }
    }
    return;
  }
  await db.transaction('rw', [db.collections, db.books], async () => {
    await db.collections.delete(id);
    const affected = await db.books.toArray();
    for (const book of affected) {
      if (book.collectionIds.includes(id)) {
        await db.books.update(book.id, {
          collectionIds: book.collectionIds.filter((c) => c !== id),
        });
      }
    }
  });
}

export async function clearAllData(): Promise<void> {
  await ensureStorageReady();
  mem.books.clear();
  mem.blobs.clear();
  mem.covers.clear();
  mem.thumbnails.clear();
  mem.bookmarks.clear();
  mem.highlights.clear();
  mem.collections.clear();
  if (idbAvailable) {
    await db.transaction(
      'rw',
      [db.books, db.blobs, db.covers, db.thumbnails, db.bookmarks, db.highlights, db.collections],
      async () => {
        await Promise.all([
          db.books.clear(),
          db.blobs.clear(),
          db.covers.clear(),
          db.thumbnails.clear(),
          db.bookmarks.clear(),
          db.highlights.clear(),
          db.collections.clear(),
        ]);
      }
    );
  }
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
  } catch {
    // Ignore
  }
  return null;
}
