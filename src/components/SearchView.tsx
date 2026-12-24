import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { listAllHighlights, listBooks } from '../db/database';
import { useUiStore } from '../store/useUiStore';
import { HIGHLIGHT_COLORS, type BookRecord, type HighlightRecord } from '../types';
import { formatLabel, formatPercent } from '../utils/format';
import { CoverImage } from './CoverImage';

export function SearchView() {
  const openBook = useUiStore((s) => s.openBook);
  const libraryVersion = useUiStore((s) => s.libraryVersion);

  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);

  useEffect(() => {
    Promise.all([listBooks(), listAllHighlights()])
      .then(([b, h]) => {
        setBooks(b);
        setHighlights(h);
      })
      .catch(() => {});
  }, [libraryVersion]);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const needle = query.trim().toLowerCase();

  const matchingBooks = useMemo(() => {
    if (!needle) return books.slice(0, 8);
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(needle) ||
        b.author.toLowerCase().includes(needle)
    );
  }, [books, needle]);

  const matchingHighlights = useMemo(() => {
    if (!needle) return highlights.slice(0, 12);
    return highlights.filter(
      (h) =>
        h.text.toLowerCase().includes(needle) ||
        h.note.toLowerCase().includes(needle)
    );
  }, [highlights, needle]);

  return (
    <div
      className="min-h-full bg-[var(--bg)] text-[var(--ink)]"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'calc(var(--safe-bottom) + 84px)',
      }}
    >
      <header className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--bg)] px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-3xl">
          <h1 className="font-book text-[24px] font-semibold leading-tight text-[var(--ink)] mb-2.5">
            Search
          </h1>
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, authors, highlights, notes"
              autoFocus
              className="allow-select w-full min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pl-10 pr-10 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--muted)]"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-5 space-y-6">
        {books.length === 0 ? (
          <p className="py-16 text-center text-sm text-[var(--muted)]">
            Add books to search titles, authors, and notes.
          </p>
        ) : (
          <>
            <section>
              <h2 className="text-xs font-medium text-[var(--muted)] mb-2">
                {needle ? `Books (${matchingBooks.length})` : 'On your shelf'}
              </h2>
              {matchingBooks.length === 0 ? (
                <p className="py-4 text-sm text-[var(--muted)]">No matching books.</p>
              ) : (
                <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                  {matchingBooks.map((book) => (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => openBook(book.id)}
                      className="w-full py-3 flex items-center gap-3 text-left active:opacity-80"
                    >
                      <div className="w-10 shrink-0">
                        <CoverImage book={book} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-book text-[15px] font-semibold text-[var(--ink)] truncate">
                          {book.title}
                        </div>
                        <div className="text-xs text-[var(--muted)] truncate">
                          {book.author} · {formatLabel(book.format)} · {formatPercent(book.progress)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {highlights.length > 0 && (
              <section>
                <h2 className="text-xs font-medium text-[var(--muted)] mb-2">
                  {needle ? `Highlights & notes (${matchingHighlights.length})` : 'Recent highlights'}
                </h2>
                {matchingHighlights.length === 0 ? (
                  <p className="py-4 text-sm text-[var(--muted)]">No matching highlights.</p>
                ) : (
                  <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                    {matchingHighlights.map((hl) => {
                      const parent = bookMap.get(hl.bookId);
                      const swatch = HIGHLIGHT_COLORS[hl.color]?.swatch ?? HIGHLIGHT_COLORS.amber.swatch;
                      return (
                        <button
                          key={hl.id}
                          type="button"
                          onClick={() => {
                            if (parent) openBook(parent.id);
                          }}
                          className="w-full py-3 text-left active:opacity-80"
                        >
                          <div className="flex items-center gap-2 text-[11px] text-[var(--muted)] mb-1">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: swatch }}
                            />
                            <span className="truncate font-medium">
                              {parent?.title ?? 'Book'}
                            </span>
                          </div>
                          <p className="font-book text-sm leading-relaxed text-[var(--ink)] line-clamp-3">
                            {hl.text}
                          </p>
                          {hl.note && (
                            <p className="mt-1 text-xs text-[var(--muted)] line-clamp-2">
                              Note: {hl.note}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
