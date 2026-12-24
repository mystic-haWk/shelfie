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
        paddingBottom: 'calc(var(--safe-bottom) + 5.5rem)',
      }}
    >
      <header className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--bg)] px-4 sm:px-6 py-3.5">
        <div className="mx-auto max-w-3xl">
          <h1 className="font-book text-[1.625rem] font-semibold leading-tight text-[var(--ink)] mb-3">
            Search
          </h1>
          <div className="relative">
            <Search className="w-[1.35rem] h-[1.35rem] absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, authors, notes"
              autoFocus
              className="allow-select w-full min-h-12 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] pl-11 pr-11 text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-11 min-w-11 flex items-center justify-center text-[var(--muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-5 space-y-6">
        {books.length === 0 ? (
          <p className="py-16 text-center text-base text-[var(--muted)]">
            Add books to search titles, authors, and notes.
          </p>
        ) : (
          <>
            <section>
              <h2 className="text-[1.125rem] font-semibold text-[var(--ink)] mb-2.5">
                {needle ? `Books (${matchingBooks.length})` : 'On your shelf'}
              </h2>
              {matchingBooks.length === 0 ? (
                <p className="py-4 text-base text-[var(--muted)]">No matching books.</p>
              ) : (
                <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                  {matchingBooks.map((book) => (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => openBook(book.id)}
                      className="w-full min-h-[3.5rem] py-3.5 flex items-center gap-3.5 text-left active:opacity-80"
                    >
                      <div className="w-12 shrink-0">
                        <CoverImage book={book} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-book text-[0.9375rem] font-semibold text-[var(--ink)] line-clamp-2">
                          {book.title}
                        </div>
                        <div className="mt-0.5 text-sm text-[var(--muted)] truncate">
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
                <h2 className="text-[1.125rem] font-semibold text-[var(--ink)] mb-2.5">
                  {needle
                    ? `Highlights & notes (${matchingHighlights.length})`
                    : 'Recent highlights'}
                </h2>
                {matchingHighlights.length === 0 ? (
                  <p className="py-4 text-base text-[var(--muted)]">No matching highlights.</p>
                ) : (
                  <div className="divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                    {matchingHighlights.map((hl) => {
                      const parent = bookMap.get(hl.bookId);
                      const swatch =
                        HIGHLIGHT_COLORS[hl.color]?.swatch ?? HIGHLIGHT_COLORS.amber.swatch;
                      return (
                        <button
                          key={hl.id}
                          type="button"
                          onClick={() => {
                            if (parent) openBook(parent.id);
                          }}
                          className="w-full min-h-[3.25rem] py-3.5 text-left active:opacity-80"
                        >
                          <div className="flex items-center gap-2 text-xs text-[var(--muted)] mb-1">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: swatch }}
                            />
                            <span className="truncate font-medium">
                              {parent?.title ?? 'Book'}
                            </span>
                          </div>
                          <p className="font-book text-base leading-relaxed text-[var(--ink)] line-clamp-3">
                            {hl.text}
                          </p>
                          {hl.note && (
                            <p className="mt-1 text-sm text-[var(--muted)] line-clamp-2">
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
