import { useCallback, useEffect, useRef } from 'react';

const TAP_MAX_MOVE_PX = 10;
const TAP_MAX_MS = 250;
const LONG_PRESS_MS = 400;
const SWIPE_MIN_PX = 50;
const SWIPE_MAX_MS = 550;
const SWIPE_RATIO = 1.5;
const EDGE_GUARD_PX = 16;
const DOUBLE_FIRE_GUARD_MS = 120;

export interface ReaderGestureOptions {
  /** Called with normalized viewport X fraction [0..1] on a valid tap. */
  onTap: (viewportXFraction: number) => void;
  /** Called on a valid intentional horizontal swipe. Direction is logical (prev/next already RTL-adjusted). */
  onSwipe: (direction: 'prev' | 'next') => void;
  /** Called when user taps outside an active selection to clear it. */
  onClearSelection?: () => void;
  /** Whether horizontal swipe turns pages. */
  isSwipeEnabled: () => boolean;
  /** Whether book flows right-to-left (flips swipe direction automatically). */
  isRtl: () => boolean;
  /** Whether any sheet, dialog, popover, or menu overlay is open. */
  isOverlayOpen: () => boolean;
  /** Whether current interaction should be skipped because a highlight was just clicked. */
  wasHighlightRecentlyTapped?: () => boolean;
  /** Optional custom check for non-empty text selection. */
  hasActiveSelection?: (targetDoc?: Document) => boolean;
  /** Optional check to disable tap/swipe during multi-touch pinch zoom. */
  isZoomGestureActive?: () => boolean;
  /** Optional double-tap handler (e.g. PDF zoom toggle). Returns true if consumed. */
  onDoubleTap?: (viewportXFraction: number) => boolean;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  return Boolean(
    (target as Element).closest(
      'a[href], button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable="true"], [data-interactive="true"]'
    )
  );
}

function defaultHasSelection(doc?: Document): boolean {
  try {
    const win = doc?.defaultView ?? window;
    const sel = win.getSelection();
    return Boolean(sel && !sel.isCollapsed && sel.toString().trim().length > 0);
  } catch {
    return false;
  }
}

/**
 * Converts pointer clientX inside either the parent document or a foliate-js
 * section iframe into parent viewport coordinates [0..viewportWidth].
 */
function toViewportX(clientX: number, doc?: Document): { vpX: number; vpWidth: number } {
  const vpWidth = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 390);
  if (!doc || doc === document) {
    return { vpX: clientX, vpWidth };
  }
  try {
    const frame = doc.defaultView?.frameElement as HTMLElement | null;
    if (frame) {
      const rect = frame.getBoundingClientRect();
      return { vpX: rect.left + clientX, vpWidth };
    }
  } catch {
    // Fallback to raw clientX
  }
  return { vpX: clientX, vpWidth };
}

/**
 * Attaches unified pointer-event gesture listeners (tap, swipe, long-press)
 * to any HTMLElement (PDF scroll container) or Document (foliate-js iframe).
 * Returns a strict cleanup function that removes all listeners and timers.
 */
export function attachReaderGestures(
  target: HTMLElement | Document,
  options: ReaderGestureOptions
): () => void {
  const isDoc = target.nodeType === Node.DOCUMENT_NODE;
  const doc = isDoc ? (target as Document) : target.ownerDocument ?? document;

  let activePointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let startVpX = 0;
  let startVpWidth = 390;
  let startTime = 0;
  let maxMove = 0;
  let isLongPress = false;
  let startedInteractive = false;
  let startedInEdge = false;
  let startedWithSelection = false;
  let multiTouchSeen = false;
  let activePointers = 0;
  let longPressTimer: number | null = null;
  let lastActionAt = 0;
  let lastTapAt = 0;
  let pendingSingleTapTimer: number | null = null;

  const clearLongPress = () => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const clearPendingTap = () => {
    if (pendingSingleTapTimer !== null) {
      window.clearTimeout(pendingSingleTapTimer);
      pendingSingleTapTimer = null;
    }
  };

  const resetPointerState = () => {
    clearLongPress();
    activePointerId = null;
    isLongPress = false;
    startedInteractive = false;
    startedInEdge = false;
    startedWithSelection = false;
    maxMove = 0;
  };

  const onPointerDown = (ev: Event) => {
    const e = ev as PointerEvent;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers++;

    if (activePointers > 1) {
      multiTouchSeen = true;
      clearLongPress();
      clearPendingTap();
      return;
    }

    multiTouchSeen = false;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    const { vpX, vpWidth } = toViewportX(e.clientX, isDoc ? doc : undefined);
    startVpX = vpX;
    startVpWidth = vpWidth;
    startTime = Date.now();
    maxMove = 0;
    isLongPress = false;
    startedInteractive = isInteractiveTarget(e.target);
    startedInEdge = vpX < EDGE_GUARD_PX || vpX > vpWidth - EDGE_GUARD_PX;
    startedWithSelection = options.hasActiveSelection
      ? options.hasActiveSelection(doc)
      : defaultHasSelection(doc);

    clearLongPress();
    if (!startedInteractive && !startedInEdge) {
      longPressTimer = window.setTimeout(() => {
        isLongPress = true;
        longPressTimer = null;
      }, LONG_PRESS_MS);
    }
  };

  const onPointerMove = (ev: Event) => {
    const e = ev as PointerEvent;
    if (activePointerId !== e.pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxMove) maxMove = dist;
    if (dist > TAP_MAX_MOVE_PX) {
      clearLongPress();
    }
  };

  const onPointerUp = (ev: Event) => {
    const e = ev as PointerEvent;
    activePointers = Math.max(0, activePointers - 1);
    if (activePointerId !== e.pointerId) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const elapsed = Date.now() - startTime;
    const wasMultiTouch = multiTouchSeen;
    const wasLongPress = isLongPress;
    const wasInteractive = startedInteractive;
    const wasEdge = startedInEdge;
    const hadSelectionOnDown = startedWithSelection;
    const peakMove = maxMove;
    const vpX = startVpX;
    const vpWidth = startVpWidth;

    resetPointerState();
    if (activePointers === 0) multiTouchSeen = false;

    if (wasMultiTouch || options.isZoomGestureActive?.()) return;
    if (wasEdge || wasInteractive || wasLongPress) return;
    if (options.isOverlayOpen()) return;
    if (options.wasHighlightRecentlyTapped?.()) return;

    const now = Date.now();
    if (now - lastActionAt < DOUBLE_FIRE_GUARD_MS) return;

    const hasSelNow = options.hasActiveSelection
      ? options.hasActiveSelection(doc)
      : defaultHasSelection(doc);

    // Check intentional horizontal swipe first
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (
      options.isSwipeEnabled() &&
      !hadSelectionOnDown &&
      !hasSelNow &&
      elapsed <= SWIPE_MAX_MS &&
      absDx > SWIPE_MIN_PX &&
      absDx >= absDy * SWIPE_RATIO
    ) {
      clearPendingTap();
      lastActionAt = now;
      const rtl = options.isRtl();
      const swipedLeft = dx < 0;
      const direction: 'prev' | 'next' = rtl
        ? swipedLeft
          ? 'prev'
          : 'next'
        : swipedLeft
          ? 'next'
          : 'prev';
      options.onSwipe(direction);
      return;
    }

    // Check clean tap (<=10px move, <250ms)
    if (peakMove <= TAP_MAX_MOVE_PX && elapsed < TAP_MAX_MS) {
      if (hadSelectionOnDown || hasSelNow) {
        // Wait a tick for native selection collapse or clear it explicitly
        lastActionAt = now;
        options.onClearSelection?.();
        return;
      }

      const xFrac = Math.max(0, Math.min(1, vpX / Math.max(1, vpWidth)));

      // Double-tap hook (used by PDF zoom toggle)
      if (options.onDoubleTap) {
        if (now - lastTapAt < 260) {
          lastTapAt = 0;
          clearPendingTap();
          lastActionAt = now;
          if (options.onDoubleTap(xFrac)) return;
        }
        lastTapAt = now;
        clearPendingTap();
        pendingSingleTapTimer = window.setTimeout(() => {
          pendingSingleTapTimer = null;
          if (options.isOverlayOpen() || options.wasHighlightRecentlyTapped?.()) return;
          lastActionAt = Date.now();
          options.onTap(xFrac);
        }, 210);
        return;
      }

      // Defer 0ms/micro-check so foliate-js click/show-annotation on highlights
      // can mark wasHighlightRecentlyTapped before firing tap zone.
      lastActionAt = now;
      window.setTimeout(() => {
        if (options.isOverlayOpen() || options.wasHighlightRecentlyTapped?.()) return;
        const stillHasSel = options.hasActiveSelection
          ? options.hasActiveSelection(doc)
          : defaultHasSelection(doc);
        if (stillHasSel) return;
        options.onTap(xFrac);
      }, 30);
    }
  };

  const onPointerCancel = (ev: Event) => {
    const e = ev as PointerEvent;
    activePointers = Math.max(0, activePointers - 1);
    if (activePointerId === e.pointerId) {
      resetPointerState();
    }
    if (activePointers === 0) multiTouchSeen = false;
  };

  target.addEventListener('pointerdown', onPointerDown, { passive: true });
  target.addEventListener('pointermove', onPointerMove, { passive: true });
  target.addEventListener('pointerup', onPointerUp, { passive: true });
  target.addEventListener('pointercancel', onPointerCancel, { passive: true });

  return () => {
    clearLongPress();
    clearPendingTap();
    target.removeEventListener('pointerdown', onPointerDown);
    target.removeEventListener('pointermove', onPointerMove);
    target.removeEventListener('pointerup', onPointerUp);
    target.removeEventListener('pointercancel', onPointerCancel);
  };
}

/**
 * React hook wrapper around attachReaderGestures for standard DOM refs (e.g. PDF scroll container).
 */
export function useReaderGestures(
  ref: React.RefObject<HTMLElement | null>,
  options: ReaderGestureOptions,
  enabled = true
): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const getOptions = useCallback<() => ReaderGestureOptions>(
    () => ({
      onTap: (x) => optionsRef.current.onTap(x),
      onSwipe: (dir) => optionsRef.current.onSwipe(dir),
      onClearSelection: () => optionsRef.current.onClearSelection?.(),
      isSwipeEnabled: () => optionsRef.current.isSwipeEnabled(),
      isRtl: () => optionsRef.current.isRtl(),
      isOverlayOpen: () => optionsRef.current.isOverlayOpen(),
      wasHighlightRecentlyTapped: () =>
        optionsRef.current.wasHighlightRecentlyTapped?.() ?? false,
      hasActiveSelection: (d) =>
        optionsRef.current.hasActiveSelection
          ? optionsRef.current.hasActiveSelection(d)
          : defaultHasSelection(d),
      isZoomGestureActive: () => optionsRef.current.isZoomGestureActive?.() ?? false,
      onDoubleTap: optionsRef.current.onDoubleTap
        ? (x) => optionsRef.current.onDoubleTap?.(x) ?? false
        : undefined,
    }),
    []
  );

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    return attachReaderGestures(el, getOptions());
  }, [ref, enabled, getOptions]);
}

/**
 * Coalesces rapid page-turn requests so at most ONE pending turn is queued
 * while an animated turn is already running.
 */
export function createTurnQueue(
  executeTurn: (dir: 'prev' | 'next') => Promise<void>
): (dir: 'prev' | 'next') => void {
  let busy = false;
  let queued: 'prev' | 'next' | null = null;

  const run = async (dir: 'prev' | 'next') => {
    busy = true;
    try {
      await executeTurn(dir);
    } catch {
      // Ignore navigation failures
    } finally {
      busy = false;
      if (queued) {
        const nextDir = queued;
        queued = null;
        void run(nextDir);
      }
    }
  };

  return (dir: 'prev' | 'next') => {
    if (busy) {
      queued = dir; // queue at most one pending turn
      return;
    }
    void run(dir);
  };
}
