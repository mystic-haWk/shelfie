import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FolderPlus,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteBookAndAssets,
  deleteCollection,
  listBooks,
  listCollections,
  saveCollection,
  updateBook,
} from '../db/database';
import { ACCEPT_ATTRIBUTE, importBookFiles } from '../engine/bookFactory';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import type {
  BookFormat,
  BookRecord,
  CollectionRecord,
  LibraryTab,
  SortOption,
} from '../types';
import {
  createId,
  formatBytes,
  formatLabel,
  formatPercent,
  formatRelativeDate,
} from '../utils/format';
import { BookActionSheet } from './BookActionSheet';
import { CoverImage, evictCoverCache } from './CoverImage';

const FORMAT_FILTERS: Array<{ id: 'all' | BookFormat; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'epub', label: 'EPUB' },
  { id: 'pdf', label: 'PDF' },
  { id: 'mobi', label: 'MOBI' },
  { id: 'azw3', label: 'AZW3' },
  { id: 'fb2', label: 'FB2' },
  { id: 'cbz', label: 'CBZ' },
];

const WINDOW_STEP = 60;

function useShelfColumns(): number {
  const [cols, setCols] = useState(2);
  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      if (w >= 1120) setCols(5);
      else if (w >= 860) setCols(4);
      else if (w >= 620) setCols(3);
      else setCols(2);
    };
    compute();
    window.addEventListener('resize', compute, { passive: true });
    return () => window.removeEventListener('resize', compute);
  }, []);
  return cols;
}

interface BookTileProps {
  book: BookRecord;
  onOpen: (id: string) => void;
  onLongPress: (book: BookRecord) => void;
}

const BookGridTile = memo(function BookGridTile({ book, onOpen, onLongPress }: BookTileProps) {
  const timerRef = useRef<number | null>(null);
  const movedRef = useRef(false);
  const triggeredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleTouchStart = () => {
    movedRef.current = false;
    triggeredRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      triggeredRef.current = true;
      onLongPress(book);
    }, 460);
  };

  const handleTouchMove = () => {
    movedRef.current = true;
    clearTimer();
  };

  const handleTouchEnd = () => {
    clearTimer();
  };

  const handleClick = () => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return;
    }
    onOpen(book.id);
  };

  const progressPct = Math.round(Math.max(0, Math.min(1, book.progress)) * 100);

  return (
    <div
      className="group flex flex-col min-w-0 ui-no-select"
      onContextMenu={(e) => {
        e.preventDefault();
        onLongPress(book);
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-lg active:opacity-85"
      >
        <CoverImage book={book} />
      </button>

      {/* Thin progress strip directly resting on the cover bottom */}
      <div className="mt-2 flex items-start justify-between gap-1">
        <button
          type="button"
          onClick={handleClick}
          className="min-w-0 flex-1 text-left"
        >
          <div className="font-book text-[14px] font-medium leading-snug text-[var(--ink)] line-clamp-2">
            {book.title}
          </div>
          <div className="mt-0.5 text-[12px] text-[var(--muted)] truncate">
            {book.author}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--muted)] tabular-nums">
            <span>{formatLabel(book.format)}</span>
            {book.isFinished ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Finished</span>
              </>
            ) : progressPct > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span style={{ color: 'var(--accent)' }}>{progressPct}%</span>
              </>
            ) : null}
          </div>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onLongPress(book);
          }}
          aria-label={`More options for ${book.title}`}
          className="min-h-[36px] min-w-[36px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-[var(--muted)] shrink-0"
        >
          <MoreVertical size={16} />
        </button>
      </div>

      {progressPct > 0 && !book.isFinished && (
        <div className="mt-1.5 h-[2px] w-full rounded-full bg-[var(--hairline)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent)]"
            style={{
              transformOrigin: 'left center',
              transform: `scaleX(${Math.max(0.02, progressPct / 100)})`,
            }}
          />
        </div>
      )}
    </div>
  );
});

const BookListRow = memo(function BookListRow({ book, onOpen, onLongPress }: BookTileProps) {
  const timerRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const progressPct = Math.round(Math.max(0, Math.min(1, book.progress)) * 100);

  return (
    <div
      className="book-row-offscreen flex items-center gap-3.5 py-3 border-b border-[var(--hairline)] ui-no-select"
      onContextMenu={(e) => {
        e.preventDefault();
        onLongPress(book);
      }}
    >
      <button
        type="button"
        onClick={() => {
          if (triggeredRef.current) {
            triggeredRef.current = false;
            return;
          }
          onOpen(book.id);
        }}
        onTouchStart={() => {
          triggeredRef.current = false;
          clearTimer();
          timerRef.current = window.setTimeout(() => {
            triggeredRef.current = true;
            onLongPress(book);
          }, 460);
        }}
        onTouchMove={clearTimer}
        onTouchEnd={clearTimer}
        onTouchCancel={clearTimer}
        className="flex flex-1 min-w-0 items-center gap-3.5 text-left active:opacity-80"
      >
        <div className="w-12 shrink-0">
          <CoverImage book={book} compact />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-book text-[16px] font-medium leading-snug text-[var(--ink)] truncate">
            {book.title}
          </div>
          <div className="mt-0.5 text-[12px] text-[var(--muted)] truncate">{book.author}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--muted)] tabular-nums">
            <span>{formatLabel(book.format)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(book.fileSize)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {book.isFinished
                ? 'Finished'
                : progressPct > 0
                  ? `${progressPct}%`
                  : 'Unread'}
            </span>
            {book.lastOpenedAt > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeDate(book.lastOpenedAt)}</span>
              </>
            )}
          </div>
          {progressPct > 0 && !book.isFinished && (
            <div className="mt-1.5 h-[2px] w-full max-w-[180px] rounded-full bg-[var(--hairline)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  transformOrigin: 'left center',
                  transform: `scaleX(${Math.max(0.02, progressPct / 100)})`,
                }}
              />
            </div>
          )}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onLongPress(book)}
        aria-label={`More options for ${book.title}`}
        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--muted)] shrink-0"
      >
        <MoreVertical size={18} />
      </button>
    </div>
  );
});

export function LibraryView() {
  const openBook = useUiStore((s) => s.openBook);
  const setImportStatus = useUiStore((s) => s.setImportStatus);
  const pushToast = useUiStore((s) => s.pushToast);
  const libraryVersion = useUiStore((s) => s.libraryVersion);
  const bumpLibraryVersion = useUiStore((s) => s.bumpLibraryVersion);
  const isImporting = useUiStore((s) => Boolean(s.importStatus?.active));

  const viewMode = useSettingsStore((s) => s.viewMode);
  const sortBy = useSettingsStore((s) => s.sortBy);
  const setViewMode = useSettingsStore((s) => s.setViewMode);
  const setSortBy = useSettingsStore((s) => s.setSortBy);

  const [books, setBooks] = useState<BookRecord[]>([]);
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<LibraryTab>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | BookFormat>('all');
  const [query, setQuery] = useState('');
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [actionBook, setActionBook] = useState<BookRecord | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(WINDOW_STEP);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cols = useShelfColumns();

  const reload = useCallback(async () => {
    try {
      const [b, c] = await Promise.all([listBooks(), listCollections()]);
      setBooks(b);
      setCollections(c);
    } catch (err) {
      pushToast(
        `Could not read library: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setLoaded(true);
    }
  }, [pushToast]);

  useEffect(() => {
    void reload();
  }, [reload, libraryVersion]);

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFilesSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      const list = Array.from(files);
      e.target.value = '';

      setImportStatus({ active: true, current: 0, total: list.length, fileName: list[0].name });
      try {
        const res = await importBookFiles(list, (current, total, fileName) => {
          setImportStatus({ active: true, current, total, fileName });
        });
        setImportStatus(null);
        await reload();
        bumpLibraryVersion();

        if (res.imported.length > 0) {
          pushToast(
            res.imported.length === 1
              ? `Added "${res.imported[0].title}"`
              : `Added ${res.imported.length} books`,
            'success'
          );
        }
        if (res.duplicates.length > 0) {
          pushToast(
            res.duplicates.length === 1
              ? `Skipped duplicate: ${res.duplicates[0]}`
              : `Skipped ${res.duplicates.length} duplicate files`,
            'info'
          );
        }
        if (res.errors.length > 0) {
          const first = res.errors[0];
          pushToast(
            res.errors.length === 1
              ? `${first.fileName}: ${first.reason}`
              : `${res.errors.length} files failed. First: ${first.fileName}`,
            'error'
          );
        }
      } catch (err) {
        setImportStatus(null);
        pushToast(
          `Import failed: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      }
    },
    [setImportStatus, reload, bumpLibraryVersion, pushToast]
  );

  // Reading Now featured book (1–99%, most recent first)
  const readingNowBooks = useMemo(() => {
    return books
      .filter((b) => !b.isFinished && b.progress >= 0.01 && b.progress < 0.99)
      .sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
  }, [books]);

  const featuredBook = readingNowBooks[0] ?? null;

  // Filtered and sorted list
  const filteredBooks = useMemo(() => {
    let base: BookRecord[];
    if (tab === 'reading') {
      base = readingNowBooks;
    } else if (tab === 'collections') {
      base = activeCollectionId
        ? books.filter((b) => b.collectionIds.includes(activeCollectionId))
        : [];
    } else {
      base = books;
    }

    if (formatFilter !== 'all') {
      base = base.filter((b) => b.format === formatFilter);
    }

    const needle = query.trim().toLowerCase();
    if (needle) {
      base = base.filter(
        (b) =>
          b.title.toLowerCase().includes(needle) ||
          b.author.toLowerCase().includes(needle)
      );
    }

    const sorted = [...base];
    switch (sortBy) {
      case 'title':
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'author':
        sorted.sort((a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title));
        break;
      case 'progress':
        sorted.sort((a, b) => b.progress - a.progress);
        break;
      case 'recent':
      default:
        sorted.sort(
          (a, b) =>
            Math.max(b.lastOpenedAt, b.addedAt) - Math.max(a.lastOpenedAt, a.addedAt)
        );
        break;
    }
    return sorted;
  }, [books, tab, readingNowBooks, activeCollectionId, formatFilter, query, sortBy]);

  const windowedBooks = useMemo(
    () => filteredBooks.slice(0, visibleLimit),
    [filteredBooks, visibleLimit]
  );

  // Group into horizontal shelves for CSS shelf rails
  const shelfRows = useMemo(() => {
    const rows: BookRecord[][] = [];
    for (let i = 0; i < windowedBooks.length; i += cols) {
      rows.push(windowedBooks.slice(i, i + cols));
    }
    return rows;
  }, [windowedBooks, cols]);

  // Actions
  const handleToggleCollection = useCallback(
    async (book: BookRecord, collectionId: string) => {
      const has = book.collectionIds.includes(collectionId);
      const nextIds = has
        ? book.collectionIds.filter((id) => id !== collectionId)
        : [...book.collectionIds, collectionId];
      await updateBook(book.id, { collectionIds: nextIds });
      setBooks((prev) =>
        prev.map((b) => (b.id === book.id ? { ...b, collectionIds: nextIds } : b))
      );
      setActionBook((prev) => (prev && prev.id === book.id ? { ...prev, collectionIds: nextIds } : prev));
    },
    []
  );

  const handleToggleFinished = useCallback(
    async (book: BookRecord) => {
      const nextFinished = !book.isFinished;
      const patch: Partial<BookRecord> = {
        isFinished: nextFinished,
        progress: nextFinished ? 1 : book.progress >= 0.99 ? 0 : book.progress,
      };
      await updateBook(book.id, patch);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, ...patch } : b)));
      pushToast(nextFinished ? 'Marked as finished' : 'Marked as unread', 'info');
    },
    [pushToast]
  );

  const handleDeleteBook = useCallback(
    async (book: BookRecord) => {
      try {
        await deleteBookAndAssets(book.id);
        evictCoverCache(book.id);
        setBooks((prev) => prev.filter((b) => b.id !== book.id));
        bumpLibraryVersion();
        pushToast(`Removed "${book.title}"`, 'info');
      } catch (err) {
        pushToast(
          `Could not remove book: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
      }
    },
    [bumpLibraryVersion, pushToast]
  );

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    const col: CollectionRecord = {
      id: createId(),
      name: trimmed,
      createdAt: Date.now(),
    };
    await saveCollection(col);
    setCollections((prev) => [...prev, col].sort((a, b) => a.name.localeCompare(b.name)));
    setNewCollectionName('');
    setShowNewCollection(false);
    setActiveCollectionId(col.id);
  };

  const handleDeleteCollection = async (id: string) => {
    await deleteCollection(id);
    setCollections((prev) => prev.filter((c) => c.id !== id));
    setBooks((prev) =>
      prev.map((b) => ({ ...b, collectionIds: b.collectionIds.filter((c) => c !== id) }))
    );
    if (activeCollectionId === id) setActiveCollectionId(null);
  };

  return (
    <div
      className="min-h-full bg-[var(--bg)] text-[var(--ink)]"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'calc(var(--safe-bottom) + 84px)',
      }}
    >
      {/* Hidden multi-select file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        onChange={handleFilesSelected}
        className="hidden"
        aria-hidden="true"
      />

      {/* Quiet Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--bg)] px-4 sm:px-6 ui-no-select">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4">
          <h1 className="font-book text-[24px] font-semibold leading-tight text-[var(--ink)] whitespace-nowrap shrink-0">
            Shelfie
          </h1>
          <button
            type="button"
            onClick={handleImportClick}
            disabled={isImporting}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-ink)] whitespace-nowrap shrink-0 active:opacity-90 disabled:opacity-60"
          >
            <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>{isImporting ? 'Adding…' : 'Add book'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-5">
        {/* Empty library state */}
        {loaded && books.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-16 h-20 rounded-lg border-2 border-[var(--hairline)] bg-[var(--surface)] flex items-center justify-center mb-5">
              <BookOpen size={28} strokeWidth={1.5} className="text-[var(--accent)]" />
            </div>
            <h2 className="font-book text-[24px] font-semibold leading-tight text-[var(--ink)]">
              Your shelf is quiet
            </h2>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-[var(--muted)]">
              Books stay right on this device. Add EPUB, MOBI, AZW3, FB2, CBZ, or PDF files to start reading.
            </p>
            <button
              type="button"
              onClick={handleImportClick}
              disabled={isImporting}
              className="mt-6 min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 text-sm font-medium text-[var(--accent-ink)] active:opacity-90"
            >
              <Plus size={18} aria-hidden="true" />
              <span>Add your first book</span>
            </button>
          </div>
        ) : !loaded ? (
          <div className="py-16 text-center text-sm text-[var(--muted)]">Loading library…</div>
        ) : (
          <>
            {/* Featured Continue Reading card */}
            {featuredBook && tab !== 'collections' && (
              <section className="mb-6" aria-label="Continue reading">
                <div className="text-xs font-medium text-[var(--muted)] mb-2">
                  Continue reading
                </div>
                <button
                  type="button"
                  onClick={() => openBook(featuredBook.id)}
                  className="w-full flex items-center gap-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-left active:opacity-90"
                >
                  <div className="w-20 sm:w-24 shrink-0">
                    <CoverImage book={featuredBook} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-book text-[20px] font-semibold leading-snug text-[var(--ink)] line-clamp-2">
                      {featuredBook.title}
                    </div>
                    <div className="mt-1 text-xs sm:text-sm text-[var(--muted)] truncate">
                      {featuredBook.author}
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                      <span className="font-medium" style={{ color: 'var(--accent)' }}>
                        {formatPercent(featuredBook.progress)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{featuredBook.currentLabel}</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{
                          transformOrigin: 'left center',
                          transform: `scaleX(${Math.max(0.02, featuredBook.progress)})`,
                        }}
                      />
                    </div>
                  </div>
                </button>
              </section>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[var(--hairline)] ui-no-select overflow-x-auto quiet-scroll">
              {(
                [
                  { id: 'reading', label: `Reading Now (${readingNowBooks.length})` },
                  { id: 'all', label: `All Books (${books.length})` },
                  { id: 'collections', label: `Collections (${collections.length})` },
                ] as Array<{ id: LibraryTab; label: string }>
              ).map(({ id, label }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTab(id);
                      setVisibleLimit(WINDOW_STEP);
                    }}
                    className="relative min-h-[44px] px-3 text-sm font-medium whitespace-nowrap shrink-0"
                    style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}
                  >
                    {label}
                    {active && (
                      <span
                        className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[var(--accent)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Collections sub-view */}
            {tab === 'collections' && (
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 overflow-x-auto quiet-scroll pb-1">
                    {collections.map((col) => {
                      const active = activeCollectionId === col.id;
                      const count = books.filter((b) => b.collectionIds.includes(col.id)).length;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setActiveCollectionId(active ? null : col.id)}
                          className="min-h-[40px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 tabular-nums"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface)',
                            color: active ? 'var(--accent)' : 'var(--ink)',
                          }}
                        >
                          {col.name} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewCollection((v) => !v)}
                    className="min-h-[40px] px-3 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] text-xs font-medium text-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FolderPlus size={15} />
                    <span>New</span>
                  </button>
                </div>

                {showNewCollection && (
                  <form onSubmit={handleCreateCollection} className="mb-4 flex gap-2">
                    <input
                      type="text"
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="Collection name (e.g. Weekend Reads)"
                      autoFocus
                      className="allow-select flex-1 min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium whitespace-nowrap"
                    >
                      Create
                    </button>
                  </form>
                )}

                {activeCollectionId && (
                  <div className="mb-3 flex items-center justify-between text-xs text-[var(--muted)]">
                    <span>Showing collection</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCollection(activeCollectionId)}
                      className="min-h-[36px] px-2 flex items-center gap-1 text-[var(--danger)]"
                    >
                      <Trash2 size={14} />
                      <span>Delete collection</span>
                    </button>
                  </div>
                )}

                {!activeCollectionId && collections.length > 0 && (
                  <div className="py-10 text-center text-sm text-[var(--muted)]">
                    Select a collection above to see its books.
                  </div>
                )}

                {collections.length === 0 && !showNewCollection && (
                  <div className="py-12 text-center text-sm text-[var(--muted)]">
                    No collections yet. Tap New to group your books.
                  </div>
                )}
              </div>
            )}

            {/* Filter, search, sort & layout toolbar */}
            {(tab !== 'collections' || activeCollectionId) && (
              <div className="mt-4 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
                    />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setVisibleLimit(WINDOW_STEP);
                      }}
                      placeholder="Filter by title or author"
                      aria-label="Filter library by title or author"
                      className="allow-select w-full min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pl-9 pr-9 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear filter"
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--muted)]"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort books"
                    className="min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] shrink-0 focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="recent">Recent</option>
                    <option value="title">Title</option>
                    <option value="author">Author</option>
                    <option value="progress">Progress</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                    aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--ink)] shrink-0"
                  >
                    {viewMode === 'grid' ? <List size={18} /> : <LayoutGrid size={18} />}
                  </button>
                </div>

                {/* Format filter row */}
                <div className="flex items-center gap-1.5 overflow-x-auto quiet-scroll pb-1 ui-no-select">
                  {FORMAT_FILTERS.map(({ id, label }) => {
                    const active = formatFilter === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setFormatFilter(id);
                          setVisibleLimit(WINDOW_STEP);
                        }}
                        className="min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border"
                        style={{
                          borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                          backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Books shelf grid or list */}
            {(tab !== 'collections' || activeCollectionId) && (
              <div className="mt-4">
                {filteredBooks.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[var(--muted)]">
                    {tab === 'reading'
                      ? 'Books you start reading appear here.'
                      : 'No books match this filter.'}
                  </div>
                ) : viewMode === 'grid' ? (
                  <div className="flex flex-col gap-6">
                    {shelfRows.map((row, rowIndex) => (
                      <div
                        key={`shelf-${rowIndex}-${row[0]?.id ?? ''}`}
                        className={`shelf-row pb-4 px-1 grid gap-4 sm:gap-5 ${
                          rowIndex >= 3 ? 'shelf-row-offscreen' : ''
                        }`}
                        style={{
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {row.map((book) => (
                          <BookGridTile
                            key={book.id}
                            book={book}
                            onOpen={openBook}
                            onLongPress={setActionBook}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-t border-[var(--hairline)]">
                    {windowedBooks.map((book) => (
                      <BookListRow
                        key={book.id}
                        book={book}
                        onOpen={openBook}
                        onLongPress={setActionBook}
                      />
                    ))}
                  </div>
                )}

                {filteredBooks.length > visibleLimit && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + WINDOW_STEP)}
                      className="min-h-[44px] px-5 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] text-sm font-medium text-[var(--ink)]"
                    >
                      Show more ({filteredBooks.length - visibleLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <BookActionSheet
        book={actionBook}
        collections={collections}
        onClose={() => setActionBook(null)}
        onToggleCollection={handleToggleCollection}
        onToggleFinished={handleToggleFinished}
        onDelete={handleDeleteBook}
        onCollectionCreated={(col) =>
          setCollections((prev) =>
            [...prev, col].sort((a, b) => a.name.localeCompare(b.name))
          )
        }
      />
    </div>
  );
}
