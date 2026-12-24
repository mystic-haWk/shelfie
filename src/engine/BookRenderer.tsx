import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  HIGHLIGHT_COLORS,
  type BookRecord,
  type HighlightRecord,
  type ProgressPayload,
  type ReaderSettings,
  type SearchResultItem,
  type SelectionPayload,
  type TocItem,
} from '../types';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import {
  attachReaderGestures,
  createTurnQueue,
  useReaderGestures,
} from '../hooks/useReaderGestures';
import { resolveReaderTheme } from '../utils/format';
import { loadReadingFont } from '../utils/fonts';
import {
  buildFoliateCSS,
  flattenFoliateToc,
  loadFoliateModule,
  type FoliateOverlayer,
  type FoliateViewElement,
} from './foliateEngine';
import {
  extractPageText,
  extractPdfToc,
  getEffectivePdfDpr,
  openPdfDocument,
} from './pdfEngine';

export interface BookRendererHandle {
  goTo: (target: string) => Promise<void>;
  goToFraction: (fraction: number) => Promise<void>;
  prev: () => Promise<void>;
  next: () => Promise<void>;
  search: (
    query: string,
    onUpdate: (results: SearchResultItem[], progress: number, done: boolean) => void,
    signal: AbortSignal
  ) => Promise<void>;
  clearSearch: () => void;
  addHighlight: (highlight: HighlightRecord) => void;
  removeHighlight: (highlight: HighlightRecord) => void;
  deselect: () => void;
  getCurrentPage?: () => number;
  scrollByViewport?: (direction: 'up' | 'down') => void;
}

export interface BookRendererProps {
  book: BookRecord;
  blob: Blob;
  settings: ReaderSettings;
  highlights: HighlightRecord[];
  onProgress: (payload: ProgressPayload) => void;
  onSelect: (selection: SelectionPayload | null) => void;
  onHighlightTap: (highlight: HighlightRecord) => void;
  onTocReady: (toc: TocItem[]) => void;
  onTapZone: (xFraction: number) => void;
  onReady: (info: { isFixedLayout: boolean; pageCount?: number }) => void;
  onError: (message: string) => void;
}

/* -------------------------------------------------------------------------- */
/*                               PDF Renderer                                 */
/* -------------------------------------------------------------------------- */

interface PdfPageSlotProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  zoom: number;
  isDarkFilter: boolean;
  isNight: boolean;
  isVisible: boolean;
  onMeasure?: (pageNumber: number, width: number, height: number) => void;
}

function PdfPageSlot({
  pdf,
  pageNumber,
  baseWidth,
  baseHeight,
  zoom,
  isDarkFilter,
  isNight,
  isVisible,
  onMeasure,
}: PdfPageSlotProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const taskRef = useRef<RenderTask | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!isVisible) {
      if (taskRef.current) {
        try {
          taskRef.current.cancel();
        } catch {
          // Ignore cancel race
        }
        taskRef.current = null;
      }
      // Release GPU/RAM memory for offscreen canvases
      canvas.width = 0;
      canvas.height = 0;
      setRendered(false);
      return;
    }

    let cancelled = false;

    const renderPage = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const naturalVp = page.getViewport({ scale: 1 });
        if (onMeasure) onMeasure(pageNumber, naturalVp.width, naturalVp.height);

        const targetCssWidth = Math.max(120, baseWidth * zoom);
        const scale = targetCssWidth / Math.max(1, naturalVp.width);
        const dpr = getEffectivePdfDpr();
        const renderViewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport: renderViewport });
        taskRef.current = task;
        await task.promise;
        taskRef.current = null;

        if (!cancelled) setRendered(true);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          // Keep placeholder cleanly
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (taskRef.current) {
        try {
          taskRef.current.cancel();
        } catch {
          // Ignore
        }
        taskRef.current = null;
      }
    };
  }, [pdf, pageNumber, baseWidth, zoom, isVisible, onMeasure]);

  const width = Math.round(baseWidth * zoom);
  const height = Math.round(baseHeight * zoom);
  const filter = isNight
    ? 'invert(1) hue-rotate(180deg) contrast(1.04)'
    : isDarkFilter
      ? 'invert(0.9) hue-rotate(180deg) brightness(0.95)'
      : 'none';

  return (
    <div
      data-page-number={pageNumber}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: isDarkFilter ? '#1A1816' : '#FFFFFF',
      }}
      className="relative mx-auto shrink-0 border-b border-black/5 flex items-center justify-center overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          filter,
        }}
      />
      {!rendered && (
        <span className="absolute text-xs tabular-nums opacity-45" aria-hidden="true">
          {pageNumber}
        </span>
      )}
    </div>
  );
}

const PdfBookRenderer = forwardRef<BookRendererHandle, BookRendererProps>(
  function PdfBookRenderer(
    { book, blob, settings, onProgress, onTocReady, onTapZone, onReady, onError },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
    const [pageCount, setPageCount] = useState(book.pageCount ?? 0);
    const [currentPage, setCurrentPage] = useState(() => {
      const parsed = book.locator ? parseInt(book.locator, 10) : 1;
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    });
    const [containerWidth, setContainerWidth] = useState(390);
    const [aspectRatio, setAspectRatio] = useState(1.414); // default A4 height/width
    const [zoom, setZoom] = useState(1);
    const [visiblePages, setVisiblePages] = useState<Set<number>>(() => new Set([1, 2]));
    const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
    const isPinchingRef = useRef(false);
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;
    const currentPageRef = useRef(currentPage);
    currentPageRef.current = currentPage;
    const isScrolledRef = useRef(settings.flow === 'scrolled');
    isScrolledRef.current = settings.flow === 'scrolled';
    const onTapZoneRef = useRef(onTapZone);
    onTapZoneRef.current = onTapZone;

    const appIsDark = useUiStore((s) => s.appIsDark);
    const amoledDark = useSettingsStore((s) => s.amoledDark);
    const theme = resolveReaderTheme(settings, { appIsDark, amoledDark });
    const isScrolled = settings.flow === 'scrolled';
    const prevFlowRef = useRef(settings.flow);

    // Load PDF document
    useEffect(() => {
      let alive = true;
      let loadedPdf: PDFDocumentProxy | null = null;

      openPdfDocument(blob)
        .then(async (doc) => {
          if (!alive) {
            await doc.destroy();
            return;
          }
          loadedPdf = doc;
          setPdf(doc);
          setPageCount(doc.numPages);
          const initial = Math.min(
            doc.numPages,
            Math.max(1, book.locator ? parseInt(book.locator, 10) || 1 : 1)
          );
          setCurrentPage(initial);

          // Grab aspect ratio from first page
          try {
            const p1 = await doc.getPage(1);
            const vp = p1.getViewport({ scale: 1 });
            if (alive && vp.width > 0 && vp.height > 0) {
              setAspectRatio(vp.height / vp.width);
            }
            p1.cleanup();
          } catch {
            // Keep default aspect
          }

          onReady({ isFixedLayout: true, pageCount: doc.numPages });
          const toc = await extractPdfToc(doc);
          if (alive) onTocReady(toc);

          // Initial scroll jump for scrolled mode
          if (isScrolled && initial > 1) {
            window.requestAnimationFrame(() => {
              const el = containerRef.current?.querySelector(`[data-page-number="${initial}"]`);
              el?.scrollIntoView({ block: 'start' });
            });
          }

          onProgress({
            progress: doc.numPages > 1 ? (initial - 1) / (doc.numPages - 1) : 1,
            locator: String(initial),
            label: `Page ${initial} of ${doc.numPages}`,
            isFixedLayout: true,
            pageCount: doc.numPages,
          });
        })
        .catch((err) => {
          if (!alive) return;
          onError(
            `Could not open this PDF file. It may be corrupted or encrypted. (${
              err instanceof Error ? err.message : String(err)
            })`
          );
        });

      return () => {
        alive = false;
        if (loadedPdf) {
          loadedPdf.destroy().catch(() => {});
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blob, book.id]);

    // Measure container width (deferred via rAF to avoid ResizeObserver loops when scrollbars toggle)
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      let raf = 0;
      const measure = () => {
        raf = 0;
        const w = el.clientWidth;
        if (w > 0) {
          setContainerWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
        }
      };
      const schedule = () => {
        if (!raf) raf = window.requestAnimationFrame(measure);
      };
      measure();
      const ro = new ResizeObserver(schedule);
      ro.observe(el);
      return () => {
        ro.disconnect();
        if (raf) window.cancelAnimationFrame(raf);
      };
    }, []);

    // Track visible pages in scrolled mode via scroll math (faster than 500+ observers!)
    const pageWidth = Math.max(120, containerWidth - 8);
    const pageHeight = Math.round(pageWidth * aspectRatio);

    useEffect(() => {
      if (!pdf || pageCount === 0) return;
      if (!isScrolled) {
        setVisiblePages(new Set([currentPage]));
        return;
      }

      const el = containerRef.current;
      if (!el) return;

      let raf = 0;
      const recompute = () => {
        raf = 0;
        const unit = pageHeight * zoom + 8;
        const top = el.scrollTop;
        const viewH = el.clientHeight || 700;
        const first = Math.max(1, Math.floor(top / unit) + 1);
        const last = Math.min(pageCount, Math.ceil((top + viewH) / unit) + 1);
        const nextSet = new Set<number>();
        for (let p = Math.max(1, first - 1); p <= Math.min(pageCount, last + 1); p++) {
          nextSet.add(p);
        }
        setVisiblePages(nextSet);

        const midPage = Math.min(pageCount, Math.max(1, Math.round((top + viewH * 0.35) / unit) + 1));
        setCurrentPage((prev) => {
          if (prev !== midPage) {
            onProgress({
              progress: pageCount > 1 ? (midPage - 1) / (pageCount - 1) : 1,
              locator: String(midPage),
              label: `Page ${midPage} of ${pageCount}`,
              isFixedLayout: true,
              pageCount,
            });
          }
          return midPage;
        });
      };

      const onScroll = () => {
        if (!raf) raf = window.requestAnimationFrame(recompute);
      };

      recompute();
      el.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        el.removeEventListener('scroll', onScroll);
        if (raf) window.cancelAnimationFrame(raf);
      };
    }, [pdf, pageCount, isScrolled, currentPage, pageHeight, zoom, onProgress]);

    // Keep reading position when switching from Paginated to Scrolled mode
    useEffect(() => {
      const prevFlow = prevFlowRef.current;
      prevFlowRef.current = settings.flow;
      if (!pdf || prevFlow === settings.flow || settings.flow !== 'scrolled') return;
      const target = currentPageRef.current;
      window.requestAnimationFrame(() => {
        const el = containerRef.current;
        if (!el) return;
        const slot = el.querySelector(`[data-page-number="${target}"]`);
        if (slot) {
          slot.scrollIntoView({ block: 'start' });
        } else {
          const unit = pageHeight * zoom + 8;
          el.scrollTop = Math.max(0, (target - 1) * unit);
        }
      });
    }, [pdf, settings.flow, pageHeight, zoom]);

    const jumpToPage = useCallback(
      (targetPage: number) => {
        if (pageCount <= 0) return;
        const clamped = Math.max(1, Math.min(pageCount, Math.round(targetPage)));
        setCurrentPage(clamped);
        if (isScrolled && containerRef.current) {
          const el = containerRef.current.querySelector(`[data-page-number="${clamped}"]`);
          if (el) {
            el.scrollIntoView({ block: 'start' });
          } else {
            const unit = pageHeight * zoom + 8;
            containerRef.current.scrollTop = (clamped - 1) * unit;
          }
        }
        onProgress({
          progress: pageCount > 1 ? (clamped - 1) / (pageCount - 1) : 1,
          locator: String(clamped),
          label: `Page ${clamped} of ${pageCount}`,
          isFixedLayout: true,
          pageCount,
        });
      },
      [pageCount, isScrolled, pageHeight, zoom, onProgress]
    );

    const handleMeasure = useCallback(
      (num: number, w: number, h: number) => {
        if (num === 1 && w > 0 && h > 0) {
          const ratio = h / w;
          setAspectRatio((prev) => (Math.abs(prev - ratio) > 0.02 ? ratio : prev));
        }
      },
      []
    );

    const scrollByViewport = useCallback((direction: 'up' | 'down') => {
      const el = containerRef.current;
      if (!el) return;
      const step = Math.round((el.clientHeight || window.innerHeight || 640) * 0.9);
      el.scrollBy({ top: direction === 'down' ? step : -step, behavior: 'smooth' });
      useUiStore.getState().notifyReaderTurn();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        async goTo(target: string) {
          const num = parseInt(target, 10);
          if (Number.isFinite(num)) jumpToPage(num);
        },
        async goToFraction(fraction: number) {
          const clamped = Math.max(0, Math.min(1, fraction));
          jumpToPage(Math.round(1 + clamped * Math.max(0, pageCount - 1)));
        },
        async prev() {
          jumpToPage(currentPageRef.current - 1);
          useUiStore.getState().notifyReaderTurn();
        },
        async next() {
          jumpToPage(currentPageRef.current + 1);
          useUiStore.getState().notifyReaderTurn();
        },
        scrollByViewport,
        async search(query, onUpdate, signal) {
          if (!pdf || !query.trim()) {
            onUpdate([], 1, true);
            return;
          }
          const needle = query.trim().toLowerCase();
          const collected: SearchResultItem[] = [];
          for (let p = 1; p <= pdf.numPages; p++) {
            if (signal.aborted) return;
            try {
              const page = await pdf.getPage(p);
              const text = await extractPageText(page);
              page.cleanup();
              const lower = text.toLowerCase();
              const idx = lower.indexOf(needle);
              if (idx !== -1) {
                const start = Math.max(0, idx - 36);
                const end = Math.min(text.length, idx + needle.length + 52);
                const excerpt = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
                collected.push({
                  id: `pdf-hit-${p}-${idx}`,
                  locator: String(p),
                  chapterLabel: `Page ${p}`,
                  excerpt,
                  match: text.slice(idx, idx + needle.length),
                  page: p,
                });
              }
            } catch {
              // Skip unreadable page
            }
            if (p % 4 === 0 || p === pdf.numPages) {
              onUpdate([...collected], p / pdf.numPages, false);
            }
          }
          onUpdate(collected, 1, true);
        },
        clearSearch() {},
        addHighlight() {},
        removeHighlight() {},
        deselect() {},
        getCurrentPage: () => currentPage,
      }),
      [pdf, pageCount, currentPage, jumpToPage, scrollByViewport]
    );

    const jumpToPageRef = useRef(jumpToPage);
    jumpToPageRef.current = jumpToPage;
    const scrollByViewportRef = useRef(scrollByViewport);
    scrollByViewportRef.current = scrollByViewport;

    const turnQueueRef = useRef<((dir: 'prev' | 'next') => void) | null>(null);
    if (!turnQueueRef.current) {
      turnQueueRef.current = createTurnQueue(async (dir) => {
        if (isScrolledRef.current) {
          scrollByViewportRef.current(dir === 'next' ? 'down' : 'up');
        } else {
          jumpToPageRef.current(currentPageRef.current + (dir === 'next' ? 1 : -1));
          useUiStore.getState().notifyReaderTurn();
        }
      });
    }

    // Two-finger pinch zoom only (single-finger taps & swipes handled by useReaderGestures)
    const handleTouchStart = (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        isPinchingRef.current = true;
        pinchRef.current = {
          dist: Math.hypot(dx, dy),
          zoom: zoomRef.current,
        };
      }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current && pinchRef.current.dist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const factor = Math.hypot(dx, dy) / pinchRef.current.dist;
        setZoom(Math.min(2.6, Math.max(1, pinchRef.current.zoom * factor)));
      }
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current = null;
        if (isPinchingRef.current) {
          window.setTimeout(() => {
            isPinchingRef.current = false;
          }, 120);
        }
      }
    };

    useReaderGestures(
      containerRef,
      {
        onTap: (xFrac) => onTapZoneRef.current(xFrac),
        onSwipe: (dir) => {
          if (zoomRef.current > 1.05 || isScrolledRef.current) return;
          turnQueueRef.current?.(dir);
        },
        isSwipeEnabled: () => useSettingsStore.getState().tapZoneConfig.swipeEnabled,
        isRtl: () => false,
        isOverlayOpen: () => useUiStore.getState().readerOverlayOpen,
        isZoomGestureActive: () => isPinchingRef.current,
        onDoubleTap: () => {
          setZoom((z) => (z > 1.1 ? 1 : 1.75));
          return true;
        },
      },
      Boolean(pdf)
    );

    if (!pdf) {
      return (
        <div
          className="w-full h-full flex items-center justify-center text-sm"
          style={{ backgroundColor: theme.bg, color: theme.muted }}
        >
          Opening PDF…
        </div>
      );
    }

    return (
      <div
        ref={containerRef}
        className="w-full h-full overflow-auto quiet-scroll relative"
        style={{
          backgroundColor: theme.bg,
          touchAction: zoom > 1.02 ? 'pan-x pan-y' : isScrolled ? 'pan-y' : 'manipulation',
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {isScrolled ? (
          <div className="flex flex-col gap-2 py-2 min-w-full w-fit mx-auto">
            {Array.from({ length: pageCount }, (_, i) => {
              const pNum = i + 1;
              return (
                <PdfPageSlot
                  key={pNum}
                  pdf={pdf}
                  pageNumber={pNum}
                  baseWidth={pageWidth}
                  baseHeight={pageHeight}
                  zoom={zoom}
                  isDarkFilter={theme.isDark}
                  isNight={theme.id === 'night'}
                  isVisible={visiblePages.has(pNum)}
                  onMeasure={pNum === 1 ? handleMeasure : undefined}
                />
              );
            })}
          </div>
        ) : (
          <div className="min-h-full w-fit min-w-full flex items-center justify-center py-2 px-1">
            <PdfPageSlot
              pdf={pdf}
              pageNumber={currentPage}
              baseWidth={pageWidth}
              baseHeight={pageHeight}
              zoom={zoom}
              isDarkFilter={theme.isDark}
              isNight={theme.id === 'night'}
              isVisible
              onMeasure={handleMeasure}
            />
          </div>
        )}
      </div>
    );
  }
);

/* -------------------------------------------------------------------------- */
/*                            Foliate Renderer                                */
/* -------------------------------------------------------------------------- */

const FoliateBookRenderer = forwardRef<BookRendererHandle, BookRendererProps>(
  function FoliateBookRenderer(
    {
      book,
      blob,
      settings,
      highlights,
      onProgress,
      onSelect,
      onHighlightTap,
      onTocReady,
      onTapZone,
      onReady,
      onError,
    },
    ref
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<FoliateViewElement | null>(null);
    const overlayerRef = useRef<FoliateOverlayer | null>(null);
    const highlightsRef = useRef<HighlightRecord[]>(highlights);
    const settingsRef = useRef<ReaderSettings>(settings);
    const onProgressRef = useRef(onProgress);
    const onSelectRef = useRef(onSelect);
    const onHighlightTapRef = useRef(onHighlightTap);
    const onTocReadyRef = useRef(onTocReady);
    const onTapZoneRef = useRef(onTapZone);
    const onReadyRef = useRef(onReady);
    const onErrorRef = useRef(onError);
    const [loadingMsg, setLoadingMsg] = useState('Loading book…');
    const [isLoaded, setIsLoaded] = useState(false);

    const appIsDark = useUiStore((s) => s.appIsDark);
    const amoledDark = useSettingsStore((s) => s.amoledDark);
    const appIsDarkRef = useRef(appIsDark);
    const amoledDarkRef = useRef(amoledDark);
    const prevFlowRef = useRef(settings.flow);
    const lastLocatorRef = useRef<string | null>(book.locator ?? null);

    appIsDarkRef.current = appIsDark;
    amoledDarkRef.current = amoledDark;
    highlightsRef.current = highlights;
    settingsRef.current = settings;
    onProgressRef.current = onProgress;
    onSelectRef.current = onSelect;
    onHighlightTapRef.current = onHighlightTap;
    onTocReadyRef.current = onTocReady;
    onTapZoneRef.current = onTapZone;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;

    const applyDocThemeAndTypography = useCallback(
      (
        doc: Document,
        s: ReaderSettings,
        resolved: ReturnType<typeof resolveReaderTheme>,
        cssText: string,
        stripInlineFontSize = false
      ) => {
        try {
          doc.documentElement.style.colorScheme = resolved.isDark ? 'dark' : 'light';
          doc.documentElement.style.backgroundColor = resolved.bg;
          doc.documentElement.style.color = resolved.fg;
          doc.documentElement.style.setProperty('font-size', `${s.fontSize}px`, 'important');
          if (doc.body) {
            doc.body.style.backgroundColor = resolved.bg;
            doc.body.style.color = resolved.fg;
            doc.body.style.setProperty('font-size', `${s.fontSize}px`, 'important');
          }
          if (stripInlineFontSize) {
            // Calibre/MOBI/AZW3 exports often inline style="font-size: 12pt" on paragraphs/spans.
            const styled = doc.querySelectorAll('[style*="font-size" i]');
            styled.forEach((el) => {
              if (el.tagName.toLowerCase() === 'svg') return;
              (el as HTMLElement).style?.removeProperty('font-size');
            });
          }
          // Guarantee override sheet exists even for headless XHTML sections where paginator.setStyles returns early
          const parent = doc.head ?? doc.documentElement;
          if (parent) {
            let styleEl = doc.getElementById('shelfie-reader-overrides') as HTMLStyleElement | null;
            if (!styleEl) {
              styleEl = doc.createElement('style');
              styleEl.id = 'shelfie-reader-overrides';
            }
            styleEl.textContent = cssText;
            parent.appendChild(styleEl);
          }
        } catch {
          // Ignore transient iframe document issues
        }
      },
      []
    );

    const applyRendererSettings = useCallback(
      (
        view: FoliateViewElement,
        s: ReaderSettings,
        darkState: { appIsDark: boolean; amoledDark: boolean }
      ) => {
        if (!view?.renderer) return;
        const resolved = resolveReaderTheme(s, darkState);
        view.style.backgroundColor = resolved.bg;
        view.renderer.style.backgroundColor = resolved.bg;
        if (hostRef.current) {
          hostRef.current.style.backgroundColor = resolved.bg;
        }
        if (view.isFixedLayout) {
          view.renderer.setAttribute('zoom', 'fit-page');
          return;
        }
        const flowChanged = prevFlowRef.current !== s.flow;
        prevFlowRef.current = s.flow;
        view.renderer.setAttribute('flow', s.flow === 'scrolled' ? 'scrolled' : 'paginated');
        view.renderer.setAttribute('margin', `${Math.max(12, Math.round(s.marginX * 1.4))}px`);
        view.renderer.setAttribute('gap', `${Math.max(4, Math.min(12, Math.round((s.marginX / 48) * 10)))}%`);
        view.renderer.setAttribute('max-inline-size', '760px');
        view.renderer.setAttribute('max-column-count', '1');
        if (s.pageAnimation === 'slide') {
          view.renderer.setAttribute('animated', '');
        } else {
          view.renderer.removeAttribute('animated');
        }
        loadReadingFont(s.fontFamily);
        const cssText = buildFoliateCSS(s, darkState);
        try {
          for (const content of view.renderer.getContents?.() ?? []) {
            if (content.doc) {
              loadReadingFont(s.fontFamily, content.doc);
              content.doc.documentElement.style.touchAction =
                s.flow === 'scrolled' ? 'pan-y' : 'manipulation';
              applyDocThemeAndTypography(content.doc, s, resolved, cssText, false);
            }
          }
        } catch {
          // Renderer may not have active contents yet
        }
        view.renderer.setStyles?.(cssText);
        if (flowChanged && lastLocatorRef.current) {
          const savedLocator = lastLocatorRef.current;
          window.requestAnimationFrame(() => {
            view.goTo(savedLocator).catch(() => {});
          });
        }
      },
      [applyDocThemeAndTypography]
    );

    // Mount and initialize <foliate-view>
    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;

      let alive = true;
      let view: FoliateViewElement | null = null;
      let selectionTimer: number | null = null;

      const mount = async () => {
        try {
          setIsLoaded(false);
          setLoadingMsg('Loading reader engine…');
          const { Overlayer } = await loadFoliateModule();
          if (!alive) return;
          overlayerRef.current = Overlayer;

          view = document.createElement('foliate-view') as FoliateViewElement;
          const initialTheme = resolveReaderTheme(settingsRef.current, {
            appIsDark: appIsDarkRef.current,
            amoledDark: amoledDarkRef.current,
          });
          view.style.backgroundColor = initialTheme.bg;
          host.style.backgroundColor = initialTheme.bg;
          viewRef.current = view;
          host.innerHTML = '';
          host.appendChild(view);

          // Wrap blob as File so foliate-js can inspect extension (.cbz, .fb2, .azw3, etc.)
          const file =
            blob instanceof File
              ? blob
              : new File([blob], book.fileName, { type: book.mimeType || undefined });

          setLoadingMsg('Opening book…');
          await view.open(file);
          if (!alive) {
            view.close();
            return;
          }

          view.book.transformTarget?.addEventListener('data', (ev) => {
            const detail = (ev as CustomEvent<{ data: unknown; name?: string }>).detail;
            if (!detail) return;
            detail.data = Promise.resolve(detail.data).catch(() => '');
          });

          const onRelocate = (ev: Event) => {
            const detail = (ev as CustomEvent<{
              cfi?: string;
              fraction?: number;
              tocItem?: { label?: string; href?: string };
              pageItem?: { label?: string };
              location?: { current?: number; total?: number };
            }>).detail;
            if (!detail) return;
            const label = detail.tocItem?.label
              ? detail.tocItem.label
              : detail.pageItem?.label
                ? `Page ${detail.pageItem.label}`
                : detail.location?.total
                  ? `${detail.location.current ?? 0} / ${detail.location.total}`
                  : `${Math.round((detail.fraction ?? 0) * 100)}%`;

            if (detail.cfi) lastLocatorRef.current = detail.cfi;
            onProgressRef.current({
              progress: Math.max(0, Math.min(1, detail.fraction ?? 0)),
              locator: detail.cfi ?? null,
              label,
              chapterHref: detail.tocItem?.href,
              isFixedLayout: view?.isFixedLayout ?? false,
            });
          };

          const onCreateOverlay = () => {
            // Re-render saved highlights for the newly attached chapter overlay
            const list = highlightsRef.current;
            if (list.length > 0 && view) {
              for (const hl of list) {
                view.addAnnotation({ value: hl.locator, color: hl.color, note: hl.note }).catch(() => {});
              }
            }
          };

          const onDrawAnnotation = (ev: Event) => {
            const detail = (ev as CustomEvent<{
              draw: (func: unknown, opts?: Record<string, unknown>) => void;
              annotation: { color?: string };
            }>).detail;
            const colorKey = (detail.annotation.color ?? 'amber') as keyof typeof HIGHLIGHT_COLORS;
            const fill = HIGHLIGHT_COLORS[colorKey]?.fill ?? HIGHLIGHT_COLORS.amber.fill;
            detail.draw(Overlayer.highlight, { color: fill });
          };

          let highlightTappedAt = 0;
          const docCleanups = new Map<Document, () => void>();

          const queueTurn = createTurnQueue(async (dir) => {
            if (!view) return;
            useUiStore.getState().notifyReaderTurn();
            if (dir === 'next') await view.next();
            else await view.prev();
          });

          const onShowAnnotation = (ev: Event) => {
            highlightTappedAt = Date.now();
            const detail = (ev as CustomEvent<{ value: string }>).detail;
            const hit = highlightsRef.current.find((h) => h.locator === detail.value);
            if (hit) onHighlightTapRef.current(hit);
          };

          const onLoad = (ev: Event) => {
            const detail = (ev as CustomEvent<{ doc: Document; index: number }>).detail;
            const { doc, index } = detail;
            if (!doc) return;

            // Remove stale listeners if foliate re-emits load for the same Document
            docCleanups.get(doc)?.();

            loadReadingFont(settingsRef.current.fontFamily, doc);
            const loadDarkState = {
              appIsDark: appIsDarkRef.current,
              amoledDark: amoledDarkRef.current,
            };
            const resolvedLoadTheme = resolveReaderTheme(settingsRef.current, loadDarkState);
            const loadCssText = buildFoliateCSS(settingsRef.current, loadDarkState);
            if (!view?.isFixedLayout) {
              applyDocThemeAndTypography(doc, settingsRef.current, resolvedLoadTheme, loadCssText, true);
              view?.renderer?.setStyles?.(loadCssText);
            }
            doc.documentElement.style.touchAction =
              settingsRef.current.flow === 'scrolled' ? 'pan-y' : 'manipulation';

            const checkSelection = () => {
              const sel = doc.defaultView?.getSelection();
              const text = sel?.toString().trim() ?? '';
              if (!sel || sel.isCollapsed || !text || !view) return;
              try {
                const range = sel.getRangeAt(0);
                const cfi = view.getCFI(index, range);
                const rect = range.getBoundingClientRect();
                onSelectRef.current({
                  text,
                  locator: cfi,
                  rect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
                });
              } catch {
                // Ignore transient range issues
              }
            };

            const onSelectionChange = () => {
              if (selectionTimer !== null) window.clearTimeout(selectionTimer);
              selectionTimer = window.setTimeout(() => {
                const sel = doc.defaultView?.getSelection();
                if (!sel || sel.isCollapsed || !sel.toString().trim()) {
                  onSelectRef.current(null);
                } else {
                  checkSelection();
                }
              }, 260);
            };

            const onKeyDown = (ke: KeyboardEvent) => {
              if (!view) return;
              const isRtl = view.book?.dir === 'rtl';
              if (ke.key === 'ArrowRight' || ke.key === ' ') {
                ke.preventDefault();
                queueTurn(isRtl ? 'prev' : 'next');
              } else if (ke.key === 'ArrowLeft') {
                ke.preventDefault();
                queueTurn(isRtl ? 'next' : 'prev');
              }
            };

            const detachGestures = attachReaderGestures(doc, {
              onTap: (vpXFraction) => {
                onTapZoneRef.current(vpXFraction);
              },
              onSwipe: (dir) => {
                if (settingsRef.current.flow === 'scrolled') return;
                queueTurn(dir);
              },
              onClearSelection: () => {
                try {
                  doc.defaultView?.getSelection()?.removeAllRanges();
                } catch {
                  // Ignore
                }
                onSelectRef.current(null);
              },
              isSwipeEnabled: () => useSettingsStore.getState().tapZoneConfig.swipeEnabled,
              isRtl: () => view?.book?.dir === 'rtl',
              isOverlayOpen: () => useUiStore.getState().readerOverlayOpen,
              wasHighlightRecentlyTapped: () => Date.now() - highlightTappedAt < 180,
            });

            // Prevent foliate-paginator's built-in paginated touch handlers from
            // fighting useReaderGestures (causing double turns or cancelled drags).
            // stopPropagation only — never preventDefault, so native selection & links work.
            const stopPaginatedTouch = (te: Event) => {
              if (settingsRef.current.flow === 'scrolled') return;
              const touchEvent = te as TouchEvent;
              if (touchEvent.touches && touchEvent.touches.length > 1) return;
              te.stopPropagation();
            };

            const touchHost: EventTarget = doc.defaultView ?? doc;
            touchHost.addEventListener('touchstart', stopPaginatedTouch, {
              capture: true,
              passive: true,
            });
            touchHost.addEventListener('touchmove', stopPaginatedTouch, {
              capture: true,
              passive: true,
            });
            touchHost.addEventListener('touchend', stopPaginatedTouch, {
              capture: true,
              passive: true,
            });

            doc.addEventListener('selectionchange', onSelectionChange);
            doc.addEventListener('keydown', onKeyDown);

            const cleanupDoc = () => {
              detachGestures();
              touchHost.removeEventListener('touchstart', stopPaginatedTouch, {
                capture: true,
              });
              touchHost.removeEventListener('touchmove', stopPaginatedTouch, {
                capture: true,
              });
              touchHost.removeEventListener('touchend', stopPaginatedTouch, {
                capture: true,
              });
              doc.removeEventListener('selectionchange', onSelectionChange);
              doc.removeEventListener('keydown', onKeyDown);
              doc.defaultView?.removeEventListener('pagehide', cleanupDoc);
              docCleanups.delete(doc);
            };

            doc.defaultView?.addEventListener('pagehide', cleanupDoc);
            docCleanups.set(doc, cleanupDoc);
          };

          view.addEventListener('relocate', onRelocate);
          view.addEventListener('create-overlay', onCreateOverlay);
          view.addEventListener('draw-annotation', onDrawAnnotation);
          view.addEventListener('show-annotation', onShowAnnotation);
          view.addEventListener('load', onLoad);

          applyRendererSettings(view, settingsRef.current, {
            appIsDark: appIsDarkRef.current,
            amoledDark: amoledDarkRef.current,
          });

          await view.init({
            lastLocation: book.locator ?? undefined,
            showTextStart: !book.locator,
          });
          if (!alive) return;

          useUiStore.getState().setReaderIsRtl(view.book?.dir === 'rtl');

          // Ensure existing highlights draw immediately
          for (const hl of highlightsRef.current) {
            view.addAnnotation({ value: hl.locator, color: hl.color, note: hl.note }).catch(() => {});
          }

          onReadyRef.current({ isFixedLayout: view.isFixedLayout });
          onTocReadyRef.current(flattenFoliateToc(view.book.toc));
          setIsLoaded(true);

          // Store cleanup callback on view element for unmount
          (view as unknown as { __shelfieCleanupDocs?: () => void }).__shelfieCleanupDocs = () => {
            for (const fn of Array.from(docCleanups.values())) fn();
            docCleanups.clear();
          };
        } catch (err) {
          if (!alive) return;
          onErrorRef.current(
            err instanceof Error ? err.message : 'Unable to display this book.'
          );
        }
      };

      void mount();

      return () => {
        alive = false;
        if (selectionTimer !== null) window.clearTimeout(selectionTimer);
        if (viewRef.current) {
          try {
            (viewRef.current as unknown as { __shelfieCleanupDocs?: () => void }).__shelfieCleanupDocs?.();
            viewRef.current.close();
          } catch {
            // Ignore
          }
          viewRef.current.remove();
          viewRef.current = null;
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [book.id, blob]);

    // Apply live reader appearance and app/system theme changes
    useEffect(() => {
      if (viewRef.current && isLoaded) {
        applyRendererSettings(viewRef.current, settings, { appIsDark, amoledDark });
      }
    }, [settings, appIsDark, amoledDark, isLoaded, applyRendererSettings]);

    useImperativeHandle(
      ref,
      () => ({
        async goTo(target: string) {
          await viewRef.current?.goTo(target);
        },
        async goToFraction(fraction: number) {
          await viewRef.current?.goToFraction(Math.max(0, Math.min(1, fraction)));
        },
        async prev() {
          useUiStore.getState().notifyReaderTurn();
          await viewRef.current?.prev();
        },
        async next() {
          useUiStore.getState().notifyReaderTurn();
          await viewRef.current?.next();
        },
        scrollByViewport(direction: 'up' | 'down') {
          const view = viewRef.current;
          if (!view) return;
          useUiStore.getState().notifyReaderTurn();
          if (settingsRef.current.flow === 'scrolled') {
            // foliate-paginator scrolls its internal shadow #container (not the iframe window)
            // and natively supports a pixel distance on prev(distance) / next(distance).
            const step = Math.round((window.innerHeight || 640) * 0.9);
            if (direction === 'down') view.next(step).catch(() => {});
            else view.prev(step).catch(() => {});
            return;
          }
          if (direction === 'down') view.next().catch(() => {});
          else view.prev().catch(() => {});
        },
        async search(query, onUpdate, signal) {
          const view = viewRef.current;
          const Overlayer = overlayerRef.current;
          if (!view || !query.trim()) {
            onUpdate([], 1, true);
            return;
          }
          const collected: SearchResultItem[] = [];
          let hitIndex = 0;
          try {
            const gen = view.search({
              query: query.trim(),
              draw: Overlayer?.outline,
              drawOptions: {
                color: resolveReaderTheme(settingsRef.current, {
                  appIsDark: appIsDarkRef.current,
                  amoledDark: amoledDarkRef.current,
                }).isDark
                  ? '#F5F5F2'
                  : '#0D0D0D',
                width: 2,
                radius: 3,
              },
            });
            for await (const result of gen) {
              if (signal.aborted) {
                view.clearSearch();
                return;
              }
              if (result === 'done') {
                onUpdate([...collected], 1, true);
                return;
              }
              if ('progress' in result) {
                onUpdate([...collected], result.progress, false);
              } else if ('subitems' in result) {
                for (const sub of result.subitems) {
                  collected.push({
                    id: `hit-${hitIndex++}`,
                    locator: sub.cfi,
                    chapterLabel: result.label || 'Chapter',
                    excerpt: `${sub.excerpt.pre ?? ''}${sub.excerpt.match ?? ''}${sub.excerpt.post ?? ''}`,
                    match: sub.excerpt.match,
                  });
                }
                onUpdate([...collected], 0.5, false);
              }
            }
          } catch {
            onUpdate(collected, 1, true);
          }
        },
        clearSearch() {
          try {
            viewRef.current?.clearSearch();
          } catch {
            // Ignore
          }
        },
        addHighlight(highlight) {
          viewRef.current
            ?.addAnnotation({ value: highlight.locator, color: highlight.color, note: highlight.note })
            .catch(() => {});
        },
        removeHighlight(highlight) {
          viewRef.current?.deleteAnnotation({ value: highlight.locator }).catch(() => {});
        },
        deselect() {
          try {
            viewRef.current?.deselect();
          } catch {
            // Ignore
          }
        },
      }),
      []
    );

    const theme = resolveReaderTheme(settings, { appIsDark, amoledDark });

    return (
      <div
        className="relative w-full h-full"
        style={{
          backgroundColor: theme.bg,
          touchAction: settings.flow === 'scrolled' ? 'pan-y' : 'manipulation',
        }}
      >
        <div
          ref={hostRef}
          className="w-full h-full allow-select"
          style={{ touchAction: settings.flow === 'scrolled' ? 'pan-y' : 'manipulation' }}
        />
        {!isLoaded && (
          <div
            className="absolute inset-0 flex items-center justify-center text-sm pointer-events-none"
            style={{ backgroundColor: theme.bg, color: theme.muted }}
          >
            {loadingMsg}
          </div>
        )}
      </div>
    );
  }
);

/* -------------------------------------------------------------------------- */
/*                         Unified BookRenderer Factory                       */
/* -------------------------------------------------------------------------- */

export const BookRenderer = forwardRef<BookRendererHandle, BookRendererProps>(
  function BookRenderer(props, ref) {
    if (props.book.format === 'pdf') {
      return <PdfBookRenderer ref={ref} {...props} />;
    }
    return <FoliateBookRenderer ref={ref} {...props} />;
  }
);
