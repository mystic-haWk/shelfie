import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { SearchResultItem } from '../types';
import { registerBackHandler } from '../utils/backHandler';

interface InBookSearchSheetProps {
  open: boolean;
  onClose: () => void;
  onRunSearch: (
    query: string,
    onUpdate: (results: SearchResultItem[], progress: number, done: boolean) => void,
    signal: AbortSignal
  ) => Promise<void>;
  onClearSearch: () => void;
  onJumpToResult: (locator: string) => void;
}

export function InBookSearchSheet({
  open,
  onClose,
  onRunSearch,
  onClearSearch,
  onJumpToResult,
}: InBookSearchSheetProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    return registerBackHandler(() => {
      onClose();
      return true;
    }, 30);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setHasSearched(true);
    setResults([]);
    setProgress(0);

    onRunSearch(
      q,
      (nextResults, nextProgress, done) => {
        if (controller.signal.aborted) return;
        setResults(nextResults);
        setProgress(nextProgress);
        if (done) setSearching(false);
      },
      controller.signal
    ).catch(() => {
      if (!controller.signal.aborted) setSearching(false);
    });
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setQuery('');
    setResults([]);
    setSearching(false);
    setHasSearched(false);
    setProgress(0);
    onClearSearch();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 anim-fade"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Search in book"
    >
      <div
        className="w-full max-w-lg h-[80dvh] flex flex-col rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[var(--hairline)] shrink-0" />

        <div className="px-4 py-3 border-b border-[var(--hairline)] shrink-0">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[1.125rem] font-semibold text-[var(--ink)]">Search in book</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="min-h-12 min-w-12 -mr-2 flex items-center justify-center text-[var(--muted)]"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find word or phrase…"
                autoFocus
                className="allow-select w-full min-h-12 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] pl-11 pr-11 text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear query"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-10 min-w-10 flex items-center justify-center text-[var(--muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={!query.trim()}
              className="min-h-12 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium disabled:opacity-50 shrink-0"
            >
              Find
            </button>
          </form>

          {searching && (
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent)]"
                style={{
                  transformOrigin: 'left center',
                  transform: `scaleX(${Math.max(0.05, progress)})`,
                }}
              />
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto quiet-scroll">
          {!hasSearched ? (
            <div className="py-14 px-6 text-center text-base text-[var(--muted)]">
              Enter a word or phrase to search through this book.
            </div>
          ) : results.length === 0 && !searching ? (
            <div className="py-14 px-6 text-center text-base text-[var(--muted)]">
              No matches found for “{query.trim()}”.
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onJumpToResult(item.locator);
                    onClose();
                  }}
                  className="w-full min-h-[3.25rem] px-4 py-3.5 text-left active:bg-[var(--surface-alt)]"
                >
                  <div className="text-xs font-medium text-[var(--accent)] mb-1">
                    {item.chapterLabel}
                  </div>
                  <p className="font-reading text-base text-[var(--ink)] line-clamp-3">
                    {item.excerpt}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
