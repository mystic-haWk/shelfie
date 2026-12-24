type BackHandlerFn = () => boolean;

interface Entry {
  id: number;
  priority: number; // higher runs first (sheets > reader > tabs)
  handler: BackHandlerFn;
}

let nextId = 1;
const stack: Entry[] = [];

/**
 * Registers a back-navigation handler. Returns an unregister cleanup function.
 * Priority conventions:
 *   10 = top-level nav tab fallback (Search / Settings -> Library)
 *   20 = reader view (close reader -> Library)
 *   30 = modal / bottom sheet / selection popover (close top overlay first)
 */
export function registerBackHandler(handler: BackHandlerFn, priority = 20): () => void {
  const entry: Entry = { id: nextId++, priority, handler };
  stack.push(entry);
  return () => {
    const idx = stack.findIndex((e) => e.id === entry.id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

/**
 * Runs the highest-priority handler (LIFO within same priority).
 * Returns true if the back event was consumed, false if the host app may exit.
 */
export function handleBackNavigation(): boolean {
  const ordered = [...stack].sort((a, b) =>
    b.priority !== a.priority ? b.priority - a.priority : b.id - a.id
  );
  for (const entry of ordered) {
    try {
      if (entry.handler()) return true;
    } catch (err) {
      console.error('Back handler error:', err);
    }
  }
  return false;
}

// Expose a single hook so an Android WebView wrapper can call window.shelfieBack()
if (typeof window !== 'undefined') {
  (window as unknown as { shelfieBack?: () => boolean }).shelfieBack = handleBackNavigation;
}
