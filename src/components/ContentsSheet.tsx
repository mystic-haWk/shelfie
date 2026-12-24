import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type BookmarkRecord,
  type HighlightRecord,
  type TocItem,
} from '../types';
import { formatPercent, formatRelativeDate } from '../utils/format';
import { registerBackHandler } from '../utils/backHandler';

type SheetTab = 'toc' | 'bookmarks' | 'highlights';

interface ContentsSheetProps {
  open: boolean;
  onClose: () => void;
  toc: TocItem[];
  currentChapterHref?: string;
  bookmarks: BookmarkRecord[];
  highlights: HighlightRecord[];
  onNavigate: (locator: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteHighlight: (hl: HighlightRecord) => void;
  onEditHighlightNote: (hl: HighlightRecord, note: string) => void;
}

function flattenForRender(items: TocItem[]): TocItem[] {
  const out: TocItem[] = [];
  const walk = (list: TocItem[]) => {
    for (const item of list) {
      out.push(item);
      if (item.subitems?.length) walk(item.subitems);
    }
  };
  walk(items);
  return out;
}

export function ContentsSheet({
  open,
  onClose,
  toc,
  currentChapterHref,
  bookmarks,
  highlights,
  onNavigate,
  onDeleteBookmark,
  onDeleteHighlight,
  onEditHighlightNote,
}: ContentsSheetProps) {
  const [tab, setTab] = useState<SheetTab>('toc');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (!open) return;
    setEditingId(null);
    return registerBackHandler(() => {
      onClose();
      return true;
    }, 30);
  }, [open, onClose]);

  if (!open) return null;

  const flatToc = flattenForRender(toc);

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
      aria-label="Contents, bookmarks, and highlights"
    >
      <div
        className="w-full max-w-lg h-[80dvh] flex flex-col rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[var(--hairline)] shrink-0" />

        <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-1 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto quiet-scroll min-w-0">
            {(
              [
                { id: 'toc', label: 'Contents' },
                { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})` },
                { id: 'highlights', label: `Highlights (${highlights.length})` },
              ] as Array<{ id: SheetTab; label: string }>
            ).map(({ id, label }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className="relative min-h-12 px-3 text-sm font-medium whitespace-nowrap shrink-0"
                  style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}
                >
                  {label}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contents"
            className="min-h-12 min-w-12 -mr-2 flex items-center justify-center text-[var(--muted)] shrink-0"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto quiet-scroll border-t border-[var(--hairline)]">
          {tab === 'toc' && (
            <>
              {flatToc.length === 0 ? (
                <div className="py-14 px-6 text-center text-base text-[var(--muted)]">
                  This book does not include a table of contents.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {flatToc.map((item) => {
                    const isCurrent = Boolean(
                      currentChapterHref && item.href && item.href === currentChapterHref
                    );
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.href);
                          onClose();
                        }}
                        className="w-full min-h-[3.25rem] py-3 pr-4 flex items-center text-left text-base active:bg-[var(--surface-alt)]"
                        style={{
                          paddingLeft: `${1 + Math.min(4, item.level) * 0.9}rem`,
                          color: isCurrent ? 'var(--accent)' : 'var(--ink)',
                          fontWeight: isCurrent ? 600 : item.level === 0 ? 500 : 400,
                        }}
                      >
                        <span className="line-clamp-2">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'bookmarks' && (
            <>
              {bookmarks.length === 0 ? (
                <div className="py-14 px-6 text-center text-base text-[var(--muted)]">
                  Tap the bookmark icon while reading to save a spot.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {bookmarks.map((bm) => (
                    <div key={bm.id} className="flex items-center gap-2 px-4 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(bm.locator);
                          onClose();
                        }}
                        className="flex-1 min-w-0 min-h-[3.25rem] py-1.5 text-left"
                      >
                        <div className="text-base font-medium text-[var(--ink)] truncate">
                          {bm.label}
                        </div>
                        <div className="text-sm text-[var(--muted)] tabular-nums">
                          {formatPercent(bm.progress)} · {formatRelativeDate(bm.createdAt)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        aria-label="Delete bookmark"
                        className="min-h-12 min-w-12 -mr-2 flex items-center justify-center text-[var(--muted)] shrink-0"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'highlights' && (
            <>
              {highlights.length === 0 ? (
                <div className="py-14 px-6 text-center text-base text-[var(--muted)]">
                  Select any passage while reading to highlight it or add a note.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {highlights.map((hl) => {
                    const swatch =
                      HIGHLIGHT_COLORS[hl.color]?.swatch ?? HIGHLIGHT_COLORS.amber.swatch;
                    const isEditing = editingId === hl.id;
                    return (
                      <div key={hl.id} className="px-4 py-3.5">
                        <div className="flex items-start gap-3">
                          <span
                            className="mt-2 w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: swatch }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate(hl.locator);
                              onClose();
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <p className="font-reading text-base text-[var(--ink)] line-clamp-4">
                              {hl.text}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl)}
                            aria-label="Delete highlight"
                            className="min-h-11 min-w-11 -mr-2 -mt-1 flex items-center justify-center text-[var(--muted)] shrink-0"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>

                        {isEditing ? (
                          <div className="mt-2.5 pl-6 flex flex-col gap-2">
                            <textarea
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              rows={2}
                              placeholder="Write a note…"
                              autoFocus
                              className="allow-select w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="min-h-11 px-3.5 text-sm text-[var(--muted)]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onEditHighlightNote(hl, noteDraft.trim());
                                  setEditingId(null);
                                }}
                                className="min-h-11 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 pl-6 flex items-center justify-between gap-2">
                            <span className="text-sm text-[var(--muted)] truncate">
                              {hl.note || formatRelativeDate(hl.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(hl.id);
                                setNoteDraft(hl.note);
                              }}
                              className="min-h-11 px-2.5 text-sm font-medium text-[var(--accent)] shrink-0"
                            >
                              {hl.note ? 'Edit note' : 'Add note'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
