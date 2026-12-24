import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Copy,
  List,
  MessageSquare,
  Search,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  deleteBookmark,
  deleteHighlight,
  getBook,
  getBookBlob,
  listBookmarks,
  listHighlights,
  saveBookmark,
  saveHighlight,
  updateBook,
} from '../db/database';
import { BookRenderer, type BookRendererHandle } from '../engine/BookRenderer';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import {
  HIGHLIGHT_COLORS,
  type BookmarkRecord,
  type BookRecord,
  type HighlightColor,
  type HighlightRecord,
  type ProgressPayload,
  type SelectionPayload,
  type TocItem,
} from '../types';
import { registerBackHandler } from '../utils/backHandler';
import { createId, formatPercent, resolveReaderTheme } from '../utils/format';
import { setWakeLockEnabled } from '../utils/wakeLock';
import { AppearanceSheet } from './AppearanceSheet';
import { ContentsSheet } from './ContentsSheet';
import { InBookSearchSheet } from './InBookSearchSheet';
import { TapZoneOverlay, resolveEffectiveZones } from './TapZoneOverlay';

interface ReaderViewProps {
  bookId: string;
}

export function ReaderView({ bookId }: ReaderViewProps) {
  const closeBook = useUiStore((s) => s.closeBook);
  const pushToast = useUiStore((s) => s.pushToast);
  const bumpLibraryVersion = useUiStore((s) => s.bumpLibraryVersion);
  const setReaderOverlayOpen = useUiStore((s) => s.setReaderOverlayOpen);
  const readerTurnSeq = useUiStore((s) => s.readerTurnSeq);
  const readerIsRtl = useUiStore((s) => s.readerIsRtl);
  const appIsDark = useUiStore((s) => s.appIsDark);

  const settings = useSettingsStore((s) => s.readerSettings);
  const amoledDark = useSettingsStore((s) => s.amoledDark);
  const tapZoneConfig = useSettingsStore((s) => s.tapZoneConfig);
  const hasSeenTapZoneHint = useSettingsStore((s) => s.hasSeenTapZoneHint);
  const markTapZoneHintSeen = useSettingsStore((s) => s.markTapZoneHintSeen);
  const updateReaderSettings = useSettingsStore((s) => s.updateReaderSettings);
  const resetReaderSettings = useSettingsStore((s) => s.resetReaderSettings);

  const rendererRef = useRef<BookRendererHandle | null>(null);
  const [book, setBook] = useState<BookRecord | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [barsVisible, setBarsVisible] = useState(false);

  const [isFixedLayout, setIsFixedLayout] = useState(false);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);

  const [progress, setProgress] = useState(0);
  const [locator, setLocator] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [chapterHref, setChapterHref] = useState<string | undefined>(undefined);

  const [showAppearance, setShowAppearance] = useState(false);
  const [showContents, setShowContents] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  const [selection, setSelection] = useState<SelectionPayload | null>(null);
  const [noteComposer, setNoteComposer] = useState<{
    selection: SelectionPayload;
    color: HighlightColor;
    note: string;
  } | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<HighlightRecord | null>(null);
  const [showZoneHint, setShowZoneHint] = useState(false);
  const hintTimerRef = useRef<number | null>(null);
  const initialTurnSeqRef = useRef(readerTurnSeq);

  // Throttled progress persistence (max once per second)
  const pendingProgressRef = useRef<ProgressPayload | null>(null);
  const lastSaveRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);

  const flushProgressSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const payload = pendingProgressRef.current;
    if (!payload) return;
    pendingProgressRef.current = null;
    lastSaveRef.current = Date.now();
    updateBook(bookId, {
      progress: payload.progress,
      locator: payload.locator,
      currentLabel: payload.label,
      lastOpenedAt: Date.now(),
      isFinished: payload.progress >= 0.995,
      ...(typeof payload.isFixedLayout === 'boolean'
        ? { isFixedLayout: payload.isFixedLayout }
        : {}),
      ...(payload.pageCount ? { pageCount: payload.pageCount } : {}),
    }).catch(() => {});
  }, [bookId]);

  const scheduleProgressSave = useCallback(
    (payload: ProgressPayload) => {
      pendingProgressRef.current = payload;
      const elapsed = Date.now() - lastSaveRef.current;
      if (elapsed >= 1000) {
        flushProgressSave();
      } else if (saveTimerRef.current === null) {
        saveTimerRef.current = window.setTimeout(flushProgressSave, 1000 - elapsed);
      }
    },
    [flushProgressSave]
  );

  // Load book metadata, blob, bookmarks, highlights
  useEffect(() => {
    let alive = true;
    Promise.all([
      getBook(bookId),
      getBookBlob(bookId),
      listBookmarks(bookId),
      listHighlights(bookId),
    ])
      .then(([b, fileBlob, bms, hls]) => {
        if (!alive) return;
        if (!b || !fileBlob) {
          setLoadError('This book file could not be found in local storage.');
          return;
        }
        setBook(b);
        setBlob(fileBlob);
        setIsFixedLayout(b.isFixedLayout);
        setProgress(b.progress);
        setLocator(b.locator);
        setLocationLabel(b.currentLabel);
        setBookmarks(bms);
        setHighlights(hls);
        updateBook(b.id, { lastOpenedAt: Date.now() }).catch(() => {});
      })
      .catch((err) => {
        if (!alive) return;
        setLoadError(
          `Could not open book: ${err instanceof Error ? err.message : String(err)}`
        );
      });

    return () => {
      alive = false;
      flushProgressSave();
      bumpLibraryVersion();
    };
  }, [bookId, flushProgressSave, bumpLibraryVersion]);

  // Flush on pagehide / tab switch
  useEffect(() => {
    const onHide = () => flushProgressSave();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [flushProgressSave]);

  // Wake Lock synced to keepScreenOn
  useEffect(() => {
    setWakeLockEnabled(settings.keepScreenOn);
    return () => setWakeLockEnabled(false);
  }, [settings.keepScreenOn]);

  // Keep global overlay flag synced so gesture handlers ignore taps while any sheet/menu is open
  useEffect(() => {
    const anyOpen =
      showAppearance ||
      showContents ||
      showSearch ||
      Boolean(noteComposer) ||
      Boolean(activeHighlight) ||
      showZoneHint;
    setReaderOverlayOpen(anyOpen);
    return () => setReaderOverlayOpen(false);
  }, [showAppearance, showContents, showSearch, noteComposer, activeHighlight, showZoneHint, setReaderOverlayOpen]);

  // Hide reader bars automatically when any page turn occurs
  useEffect(() => {
    if (readerTurnSeq !== initialTurnSeqRef.current) {
      initialTurnSeqRef.current = readerTurnSeq;
      setBarsVisible(false);
    }
  }, [readerTurnSeq]);

  // Optional native volume key bridge when enabled
  useEffect(() => {
    if (!tapZoneConfig.volumeKeysEnabled) return;
    const supported =
      typeof window !== 'undefined' &&
      ('shelfieVolumeKeys' in window || navigator.userAgent.includes('ShelfieAndroid'));
    if (!supported) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeDown' || e.key === 'VolumeDown') {
        e.preventDefault();
        rendererRef.current?.next().catch(() => {});
      } else if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
        e.preventDefault();
        rendererRef.current?.prev().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tapZoneConfig.volumeKeysEnabled]);

  // Back navigation handler (priority 20: below sheets at 30)
  useEffect(() => {
    return registerBackHandler(() => {
      if (showZoneHint) {
        if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
        setShowZoneHint(false);
        return true;
      }
      if (noteComposer) {
        setNoteComposer(null);
        return true;
      }
      if (activeHighlight) {
        setActiveHighlight(null);
        return true;
      }
      if (selection) {
        setSelection(null);
        rendererRef.current?.deselect();
        return true;
      }
      flushProgressSave();
      closeBook();
      return true;
    }, 20);
  }, [showZoneHint, noteComposer, activeHighlight, selection, flushProgressSave, closeBook]);

  // Cleanup hint timer on unmount
  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const isBookmarked = useMemo(() => {
    if (!locator) return false;
    return bookmarks.some(
      (b) => b.locator === locator || Math.abs(b.progress - progress) < 0.008
    );
  }, [bookmarks, locator, progress]);

  const handleToggleBookmark = useCallback(async () => {
    if (!locator) return;
    const existing = bookmarks.find(
      (b) => b.locator === locator || Math.abs(b.progress - progress) < 0.008
    );
    if (existing) {
      await deleteBookmark(existing.id);
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
      pushToast('Bookmark removed', 'info');
    } else {
      const bm: BookmarkRecord = {
        id: createId(),
        bookId,
        locator,
        label: locationLabel || `${formatPercent(progress)}`,
        progress,
        createdAt: Date.now(),
      };
      await saveBookmark(bm);
      setBookmarks((prev) => [...prev, bm].sort((a, b) => a.progress - b.progress));
      pushToast('Bookmark saved', 'success');
    }
  }, [locator, bookmarks, progress, bookId, locationLabel, pushToast]);

  const handleProgress = useCallback(
    (payload: ProgressPayload) => {
      setProgress(payload.progress);
      setLocator(payload.locator);
      setLocationLabel(payload.label);
      if (payload.chapterHref !== undefined) setChapterHref(payload.chapterHref);
      if (typeof payload.isFixedLayout === 'boolean') setIsFixedLayout(payload.isFixedLayout);
      scheduleProgressSave(payload);
    },
    [scheduleProgressSave]
  );

  const executeZoneAction = useCallback(
    (action: ReturnType<typeof resolveEffectiveZones>['leftAction']) => {
      switch (action) {
        case 'prev':
          if (settings.flow === 'scrolled' && rendererRef.current?.scrollByViewport) {
            rendererRef.current.scrollByViewport('up');
          } else {
            rendererRef.current?.prev().catch(() => {});
          }
          setBarsVisible(false);
          break;
        case 'next':
          if (settings.flow === 'scrolled' && rendererRef.current?.scrollByViewport) {
            rendererRef.current.scrollByViewport('down');
          } else {
            rendererRef.current?.next().catch(() => {});
          }
          setBarsVisible(false);
          break;
        case 'scroll-up':
          rendererRef.current?.scrollByViewport?.('up');
          setBarsVisible(false);
          break;
        case 'scroll-down':
          rendererRef.current?.scrollByViewport?.('down');
          setBarsVisible(false);
          break;
        case 'menu':
          setBarsVisible((v) => !v);
          break;
        case 'none':
        default:
          break;
      }
    },
    [settings.flow]
  );

  const handleTapZone = useCallback(
    (xFraction: number) => {
      if (showAppearance || showContents || showSearch || showZoneHint) {
        return;
      }
      if (selection || noteComposer || activeHighlight) {
        setSelection(null);
        setActiveHighlight(null);
        rendererRef.current?.deselect();
        return;
      }

      const zones = resolveEffectiveZones(tapZoneConfig, readerIsRtl);
      const pct = xFraction * 100;
      if (pct < zones.leftWidth) {
        executeZoneAction(zones.leftAction);
      } else if (pct > 100 - zones.rightWidth) {
        executeZoneAction(zones.rightAction);
      } else {
        executeZoneAction(zones.centerAction);
      }
    },
    [
      tapZoneConfig,
      readerIsRtl,
      showAppearance,
      showContents,
      showSearch,
      showZoneHint,
      selection,
      noteComposer,
      activeHighlight,
      executeZoneAction,
    ]
  );

  const handleCreateHighlight = useCallback(
    async (sel: SelectionPayload, color: HighlightColor, note = '') => {
      const record: HighlightRecord = {
        id: createId(),
        bookId,
        locator: sel.locator,
        page: sel.page,
        text: sel.text,
        note,
        color,
        createdAt: Date.now(),
      };
      await saveHighlight(record);
      setHighlights((prev) => [record, ...prev]);
      rendererRef.current?.addHighlight(record);
      rendererRef.current?.deselect();
      setSelection(null);
      setNoteComposer(null);
      pushToast(note ? 'Highlight and note saved' : 'Highlight saved', 'success');
    },
    [bookId, pushToast]
  );

  const handleDeleteHighlight = useCallback(
    async (hl: HighlightRecord) => {
      await deleteHighlight(hl.id);
      setHighlights((prev) => prev.filter((h) => h.id !== hl.id));
      rendererRef.current?.removeHighlight(hl);
      setActiveHighlight(null);
      pushToast('Highlight removed', 'info');
    },
    [pushToast]
  );

  const handleEditHighlightNote = useCallback(
    async (hl: HighlightRecord, note: string) => {
      const updated: HighlightRecord = { ...hl, note };
      await saveHighlight(updated);
      setHighlights((prev) => prev.map((h) => (h.id === hl.id ? updated : h)));
      setActiveHighlight((prev) => (prev && prev.id === hl.id ? updated : prev));
    },
    []
  );

  const handleChangeHighlightColor = useCallback(
    async (hl: HighlightRecord, color: HighlightColor) => {
      const updated: HighlightRecord = { ...hl, color };
      await saveHighlight(updated);
      setHighlights((prev) => prev.map((h) => (h.id === hl.id ? updated : h)));
      rendererRef.current?.removeHighlight(hl);
      rendererRef.current?.addHighlight(updated);
      setActiveHighlight(updated);
    },
    []
  );

  const handleCopyText = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        pushToast('Copied to clipboard', 'success');
      } catch {
        pushToast('Could not copy text', 'error');
      }
      setSelection(null);
      rendererRef.current?.deselect();
    },
    [pushToast]
  );

  const handleCloseReader = useCallback(() => {
    flushProgressSave();
    closeBook();
  }, [flushProgressSave, closeBook]);

  const handleReady = useCallback(
    (info: { isFixedLayout: boolean; pageCount?: number }) => {
      setIsFixedLayout(info.isFixedLayout);
      const isFirstRun = !hasSeenTapZoneHint;
      const shouldShow = isFirstRun || tapZoneConfig.showZonesBriefly;
      if (shouldShow) {
        setShowZoneHint(true);
        if (isFirstRun) markTapZoneHintSeen();
        if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
        hintTimerRef.current = window.setTimeout(() => {
          setShowZoneHint(false);
          hintTimerRef.current = null;
        }, isFirstRun ? 3000 : 1800);
      }
    },
    [hasSeenTapZoneHint, tapZoneConfig.showZonesBriefly, markTapZoneHintSeen]
  );

  const readerTheme = resolveReaderTheme(settings, { appIsDark, amoledDark });
  const dimOpacity = Math.max(0, Math.min(0.7, 1 - settings.brightness));
  const isPdf = book?.format === 'pdf';

  if (loadError) {
    return (
      <div
        className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center bg-[var(--bg)] text-[var(--ink)]"
        style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
      >
        <p className="font-book text-xl font-semibold mb-2">Unable to open book</p>
        <p className="text-base text-[var(--muted)] max-w-sm leading-relaxed mb-6">
          {loadError}
        </p>
        <button
          type="button"
          onClick={handleCloseReader}
          className="min-h-12 px-6 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-base font-medium"
        >
          Back to library
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden"
      style={
        {
          backgroundColor: readerTheme.bg,
          color: readerTheme.fg,
          '--bg': readerTheme.isDark
            ? readerTheme.bg
            : `color-mix(in srgb, ${readerTheme.bg} 93%, ${readerTheme.fg} 7%)`,
          '--surface': readerTheme.isDark
            ? `color-mix(in srgb, ${readerTheme.bg} 90%, #FFFFFF 10%)`
            : readerTheme.bg,
          '--ink': readerTheme.fg,
          '--muted': readerTheme.muted,
          '--hairline': readerTheme.hairline,
          '--accent': readerTheme.fg,
          '--accent-ink': readerTheme.bg,
          '--accent-soft': readerTheme.isDark
            ? 'rgba(255, 255, 255, 0.12)'
            : 'rgba(0, 0, 0, 0.08)',
        } as React.CSSProperties
      }
    >
      {/* Full-bleed reading canvas */}
      <div
        className="w-full h-full"
        style={{
          paddingTop: 'var(--safe-top)',
          paddingBottom: 'var(--safe-bottom)',
          paddingLeft: 'var(--safe-left)',
          paddingRight: 'var(--safe-right)',
        }}
      >
        {book && blob ? (
          <BookRenderer
            ref={rendererRef}
            book={book}
            blob={blob}
            settings={settings}
            highlights={highlights}
            onProgress={handleProgress}
            onSelect={setSelection}
            onHighlightTap={setActiveHighlight}
            onTocReady={setToc}
            onTapZone={handleTapZone}
            onReady={handleReady}
            onError={setLoadError}
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-sm"
            style={{ color: readerTheme.muted }}
          >
            Opening book…
          </div>
        )}
      </div>

      {/* In-app brightness dim overlay */}
      {dimOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-45 pointer-events-none bg-black"
          style={{ opacity: dimOpacity }}
        />
      )}

      {/* Top Reader Bar (hidden by default) */}
      <header
        className="fixed top-0 left-0 right-0 z-50 border-b bar-transition ui-no-select"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: readerTheme.bg,
          borderColor: readerTheme.hairline,
          color: readerTheme.fg,
          paddingTop: 'var(--safe-top)',
          paddingLeft: 'var(--safe-left)',
          paddingRight: 'var(--safe-right)',
          opacity: barsVisible ? 1 : 0,
          transform: barsVisible ? 'translate3d(0,0,0)' : 'translate3d(0,-100%,0)',
          pointerEvents: barsVisible ? 'auto' : 'none',
        }}
      >
        <div className="flex h-[3.5rem] items-center gap-1 px-2">
          <button
            type="button"
            onClick={handleCloseReader}
            aria-label="Back to library"
            className="min-h-12 min-w-12 flex items-center justify-center rounded-xl shrink-0"
          >
            <ArrowLeft className="w-[1.4rem] h-[1.4rem]" />
          </button>

          <div className="min-w-0 flex-1 pr-3 pl-1">
            <div className="font-book text-[1.0625rem] font-medium truncate">
              {book?.title ?? ''}
            </div>
          </div>
        </div>
      </header>

      {/* Bottom Reader Bar (hidden by default) */}
      <footer
        className="fixed bottom-0 left-0 right-0 z-50 border-t bar-transition ui-no-select"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: readerTheme.bg,
          borderColor: readerTheme.hairline,
          color: readerTheme.fg,
          paddingBottom: 'var(--safe-bottom)',
          paddingLeft: 'var(--safe-left)',
          paddingRight: 'var(--safe-right)',
          opacity: barsVisible ? 1 : 0,
          transform: barsVisible ? 'translate3d(0,0,0)' : 'translate3d(0,100%,0)',
          pointerEvents: barsVisible ? 'auto' : 'none',
        }}
      >
        <div className="px-4 pt-2 pb-1.5">
          <input
            type="range"
            aria-label="Reading progress"
            className="shelfie-range w-full"
            min={0}
            max={1}
            step={0.002}
            value={progress}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setProgress(v);
              rendererRef.current?.goToFraction(v).catch(() => {});
            }}
          />
          <div
            className="flex items-center justify-between gap-3 text-xs tabular-nums pb-0.5"
            style={{ color: readerTheme.muted }}
          >
            <span className="truncate">{locationLabel || 'Starting'}</span>
            <span className="shrink-0">{formatPercent(progress)}</span>
          </div>
        </div>

        <div
          className="grid grid-cols-4 border-t"
          style={{ borderColor: readerTheme.hairline }}
        >
          <button
            type="button"
            onClick={() => setShowContents(true)}
            aria-label="Contents"
            className="min-h-[3.5rem] py-1.5 flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: readerTheme.fg }}
          >
            <List className="w-[1.35rem] h-[1.35rem] shrink-0" />
            <span>Contents</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSearch(true)}
            aria-label="Search in book"
            className="min-h-[3.5rem] py-1.5 flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: readerTheme.fg }}
          >
            <Search className="w-[1.35rem] h-[1.35rem] shrink-0" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAppearance(true)}
            aria-label="Appearance settings"
            className="min-h-[3.5rem] py-1.5 flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: readerTheme.fg }}
          >
            <Type className="w-[1.35rem] h-[1.35rem] shrink-0" />
            <span>Aa</span>
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
            className="min-h-[3.5rem] py-1.5 flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: readerTheme.fg }}
          >
            <Bookmark
              className="w-[1.35rem] h-[1.35rem] shrink-0"
              fill={isBookmarked ? 'currentColor' : 'none'}
            />
            <span>{isBookmarked ? 'Saved' : 'Bookmark'}</span>
          </button>
        </div>
      </footer>

      {/* Text selection action bar */}
      {selection && !noteComposer && (
        <div
          className="fixed left-3 right-3 z-50 mx-auto max-w-sm rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2 flex items-center justify-between gap-1 anim-toast ui-no-select"
          style={{ bottom: 'calc(var(--safe-bottom) + 1.25rem)' }}
        >
          <div className="flex items-center gap-1">
            {(['amber', 'sage', 'sky', 'rose'] as HighlightColor[]).map((colorKey) => (
              <button
                key={colorKey}
                type="button"
                aria-label={`Highlight ${HIGHLIGHT_COLORS[colorKey].label}`}
                onClick={() => handleCreateHighlight(selection, colorKey)}
                className="min-h-11 min-w-11 flex items-center justify-center rounded-full"
              >
                <span
                  className="w-7 h-7 rounded-full border border-black/10"
                  style={{ backgroundColor: HIGHLIGHT_COLORS[colorKey].swatch }}
                />
              </button>
            ))}
          </div>

          <div className="h-7 w-[1px] bg-[var(--hairline)]" aria-hidden="true" />

          <button
            type="button"
            onClick={() =>
              setNoteComposer({ selection, color: 'amber', note: '' })
            }
            aria-label="Add note"
            className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-[var(--ink)]"
          >
            <MessageSquare className="w-[1.3rem] h-[1.3rem]" />
          </button>

          <button
            type="button"
            onClick={() => handleCopyText(selection.text)}
            aria-label="Copy selected text"
            className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-[var(--ink)]"
          >
            <Copy className="w-[1.3rem] h-[1.3rem]" />
          </button>
        </div>
      )}

      {/* Note composer modal */}
      {noteComposer && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 anim-fade"
          onClick={() => setNoteComposer(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] p-4 anim-sheet"
            style={{ paddingBottom: 'calc(var(--safe-bottom) + 1rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-base font-semibold text-[var(--ink)]">Add note</span>
              <button
                type="button"
                onClick={() => setNoteComposer(null)}
                className="min-h-11 min-w-11 -mr-2 flex items-center justify-center text-[var(--muted)]"
                aria-label="Close note"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <p className="font-reading text-sm text-[var(--muted)] line-clamp-3 mb-3">
              “{noteComposer.selection.text}”
            </p>
            <div className="flex items-center gap-2 mb-3">
              {(['amber', 'sage', 'sky', 'rose'] as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNoteComposer((prev) => (prev ? { ...prev, color: c } : null))}
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-full border-2"
                  style={{
                    borderColor: noteComposer.color === c ? 'var(--accent)' : 'transparent',
                  }}
                >
                  <span
                    className="w-6 h-6 rounded-full"
                    style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                  />
                </button>
              ))}
            </div>
            <textarea
              value={noteComposer.note}
              onChange={(e) =>
                setNoteComposer((prev) => (prev ? { ...prev, note: e.target.value } : null))
              }
              rows={3}
              placeholder="Write your thought…"
              autoFocus
              className="allow-select w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-3 text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteComposer(null)}
                className="min-h-12 px-4 text-sm text-[var(--muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCreateHighlight(
                    noteComposer.selection,
                    noteComposer.color,
                    noteComposer.note.trim()
                  )
                }
                className="min-h-12 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium"
              >
                Save highlight
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Existing highlight popover */}
      {activeHighlight && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 anim-fade"
          onClick={() => setActiveHighlight(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] p-4 anim-sheet"
            style={{ paddingBottom: 'calc(var(--safe-bottom) + 1rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                {(['amber', 'sage', 'sky', 'rose'] as HighlightColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleChangeHighlightColor(activeHighlight, c)}
                    className="min-h-11 min-w-11 flex items-center justify-center rounded-full border-2"
                    style={{
                      borderColor: activeHighlight.color === c ? 'var(--accent)' : 'transparent',
                    }}
                    aria-label={`Change color to ${HIGHLIGHT_COLORS[c].label}`}
                  >
                    <span
                      className="w-6 h-6 rounded-full"
                      style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleDeleteHighlight(activeHighlight)}
                aria-label="Delete highlight"
                className="min-h-11 min-w-11 -mr-1 flex items-center justify-center text-[var(--danger)]"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
            <p className="font-reading text-base text-[var(--ink)] line-clamp-4 mb-3">
              {activeHighlight.text}
            </p>
            <textarea
              defaultValue={activeHighlight.note}
              rows={2}
              placeholder="Add a note…"
              onBlur={(e) => handleEditHighlightNote(activeHighlight, e.target.value.trim())}
              className="allow-select w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-3 text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleCopyText(activeHighlight.text)}
                className="min-h-12 px-4 rounded-xl border border-[var(--hairline)] text-sm text-[var(--ink)]"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() => setActiveHighlight(null)}
                className="min-h-12 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheets */}
      <AppearanceSheet
        open={showAppearance}
        onClose={() => setShowAppearance(false)}
        settings={settings}
        onChange={updateReaderSettings}
        onReset={resetReaderSettings}
        isPdf={Boolean(isPdf)}
        isFixedLayout={isFixedLayout}
      />

      <ContentsSheet
        open={showContents}
        onClose={() => setShowContents(false)}
        toc={toc}
        currentChapterHref={chapterHref}
        bookmarks={bookmarks}
        highlights={highlights}
        onNavigate={(target) => {
          rendererRef.current?.goTo(target).catch(() => {});
        }}
        onDeleteBookmark={async (id) => {
          await deleteBookmark(id);
          setBookmarks((prev) => prev.filter((b) => b.id !== id));
        }}
        onDeleteHighlight={handleDeleteHighlight}
        onEditHighlightNote={handleEditHighlightNote}
      />

      <InBookSearchSheet
        open={showSearch}
        onClose={() => setShowSearch(false)}
        onRunSearch={(q, onUpdate, signal) =>
          rendererRef.current
            ? rendererRef.current.search(q, onUpdate, signal)
            : Promise.resolve()
        }
        onClearSearch={() => rendererRef.current?.clearSearch()}
        onJumpToResult={(target) => {
          rendererRef.current?.goTo(target).catch(() => {});
        }}
      />

      {showZoneHint && (
        <TapZoneOverlay
          variant="hint"
          config={tapZoneConfig}
          isRtl={readerIsRtl}
          onDismiss={() => {
            if (hintTimerRef.current !== null) {
              window.clearTimeout(hintTimerRef.current);
              hintTimerRef.current = null;
            }
            setShowZoneHint(false);
          }}
        />
      )}
    </div>
  );
}
