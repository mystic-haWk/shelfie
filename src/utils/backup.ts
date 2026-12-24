import {
  db,
  ensureStorageReady,
  listAllBookmarks,
  listAllHighlights,
  listBooks,
  listCollections,
  saveBookmark,
  saveCollection,
  saveHighlight,
  updateBook,
} from '../db/database';
import { useSettingsStore } from '../store/useSettingsStore';
import type { BackupPayload } from '../types';

export async function exportBackupJson(): Promise<void> {
  const [books, collections, bookmarks, highlights] = await Promise.all([
    listBooks(),
    listCollections(),
    listAllBookmarks(),
    listAllHighlights(),
  ]);

  const settingsState = useSettingsStore.getState();

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    uiTheme: settingsState.uiTheme,
    tapZone: settingsState.tapZone,
    liteMode: settingsState.liteMode,
    settings: settingsState.readerSettings,
    collections,
    books: books.map(({ hasCover: _hasCover, ...rest }) => rest),
    bookmarks,
    highlights,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `shelfie-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importBackupJson(file: File): Promise<{
  restoredBooks: number;
  restoredCollections: number;
  restoredBookmarks: number;
  restoredHighlights: number;
}> {
  const text = await file.text();
  let parsed: BackupPayload;
  try {
    parsed = JSON.parse(text) as BackupPayload;
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
    throw new Error('Unsupported or invalid Shelfie backup file.');
  }

  await ensureStorageReady();

  // Restore settings
  const store = useSettingsStore.getState();
  if (parsed.uiTheme) store.setUiTheme(parsed.uiTheme);
  if (parsed.tapZone) store.setTapZone(parsed.tapZone);
  if (typeof parsed.liteMode === 'boolean') store.setLiteMode(parsed.liteMode);
  if (parsed.settings) store.updateReaderSettings(parsed.settings);

  let restoredCollections = 0;
  for (const col of parsed.collections ?? []) {
    if (col && col.id && col.name) {
      await saveCollection(col);
      restoredCollections++;
    }
  }

  // Merge metadata into existing books matched by hash (or id)
  const existingBooks = await listBooks();
  const byHash = new Map(existingBooks.map((b) => [b.hash, b]));
  const byId = new Map(existingBooks.map((b) => [b.id, b]));
  const backupIdToLocalId = new Map<string, string>();

  let restoredBooks = 0;
  for (const b of parsed.books ?? []) {
    if (!b || !b.hash) continue;
    const target = byHash.get(b.hash) ?? byId.get(b.id);
    if (target) {
      backupIdToLocalId.set(b.id, target.id);
      await updateBook(target.id, {
        title: b.title || target.title,
        author: b.author || target.author,
        progress: Math.max(target.progress, b.progress ?? 0),
        locator: b.locator ?? target.locator,
        currentLabel: b.currentLabel || target.currentLabel,
        lastOpenedAt: Math.max(target.lastOpenedAt, b.lastOpenedAt ?? 0),
        isFinished: Boolean(b.isFinished || target.isFinished),
        collectionIds: Array.from(new Set([...target.collectionIds, ...(b.collectionIds ?? [])])),
      });
      restoredBooks++;
    }
  }

  let restoredBookmarks = 0;
  for (const bm of parsed.bookmarks ?? []) {
    if (!bm || !bm.id || !bm.bookId) continue;
    const localBookId = backupIdToLocalId.get(bm.bookId) ?? (byId.has(bm.bookId) ? bm.bookId : null);
    if (!localBookId) continue;
    await saveBookmark({ ...bm, bookId: localBookId });
    restoredBookmarks++;
  }

  let restoredHighlights = 0;
  for (const hl of parsed.highlights ?? []) {
    if (!hl || !hl.id || !hl.bookId) continue;
    const localBookId = backupIdToLocalId.get(hl.bookId) ?? (byId.has(hl.bookId) ? hl.bookId : null);
    if (!localBookId) continue;
    await saveHighlight({ ...hl, bookId: localBookId });
    restoredHighlights++;
  }

  // Keep db reference warm for lint
  void db;

  return {
    restoredBooks,
    restoredCollections,
    restoredBookmarks,
    restoredHighlights,
  };
}
