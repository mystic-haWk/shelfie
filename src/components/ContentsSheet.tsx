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
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Contents, bookmarks, and highlights"
    >
      <div
        className="w-full max-w-lg h-[78dvh] flex flex-col rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--hairline)] shrink-0" />

        <div className="flex items-center justify-between px-4 pt-2 pb-1 shrink-0">
          <div className="flex items-center gap-1">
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
                  className="relative min-h-[44px] px-2.5 text-xs font-medium whitespace-nowrap"
                  style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}
                >
                  {label}
                  {active && (
                    <span className="absolute bottom-0 left-2.5 right-2.5 h-[2px] rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contents"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[var(--muted)]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto quiet-scroll border-t border-[var(--hairline)]">
          {tab === 'toc' && (
            <>
              {flatToc.length === 0 ? (
                <div className="py-14 px-6 text-center text-sm text-[var(--muted)]">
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
                        className="w-full min-h-[48px] py-2.5 pr-4 flex items-center text-left text-sm active:bg-[var(--surface-alt)]"
                        style={{
                          paddingLeft: `${16 + Math.min(4, item.level) * 16}px`,
                          color: isCurrent ? 'var(--accent)' : 'var(--ink)',
                          fontWeight: isCurrent ? 600 : item.level === 0 ? 500 : 400,
                        }}
                      >
                        <span className="truncate">{item.label}</span>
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
                <div className="py-14 px-6 text-center text-sm text-[var(--muted)]">
                  Tap the bookmark icon while reading to save a spot.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center gap-2 px-4 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(bm.locator);
                          onClose();
                        }}
                        className="flex-1 min-w-0 min-h-[44px] text-left"
                      >
                        <div className="text-sm font-medium text-[var(--ink)] truncate">
                          {bm.label}
                        </div>
                        <div className="text-xs text-[var(--muted)] tabular-nums">
                          {formatPercent(bm.progress)} · {formatRelativeDate(bm.createdAt)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        aria-label="Delete bookmark"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--muted)]"
                      >
                        <Trash2 size={16} />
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
                <div className="py-14 px-6 text-center text-sm text-[var(--muted)]">
                  Select any passage while reading to highlight it or add a note.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline)]">
                  {highlights.map((hl) => {
                    const swatch = HIGHLIGHT_COLORS[hl.color]?.swatch ?? HIGHLIGHT_COLORS.amber.swatch;
                    const isEditing = editingId === hl.id;
                    return (
                      <div key={hl.id} className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <span
                            className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0"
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
                            <p className="font-book text-sm leading-relaxed text-[var(--ink)] line-clamp-4">
                              {hl.text}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl)}
                            aria-label="Delete highlight"
                            className="min-h-[38px] min-w-[38px] -mr-2 -mt-1 flex items-center justify-center text-[var(--muted)] shrink-0"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {isEditing ? (
                          <div className="mt-2 pl-5 flex flex-col gap-2">
                            <textarea
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              rows={2}
                              placeholder="Write a note…"
                              autoFocus
                              className="allow-select w-full rounded-lg border border-[var(--hairline)] bg-[var(--bg)] p-2 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="min-h-[36px] px-3 text-xs text-[var(--muted)]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onEditHighlightNote(hl, noteDraft.trim());
                                  setEditingId(null);
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1.5 pl-5 flex items-center justify-between gap-2">
                            <span className="text-xs text-[var(--muted)] truncate">
                              {hl.note || formatRelativeDate(hl.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(hl.id);
                                setNoteDraft(hl.note);
                              }}
                              className="min-h-[32px] px-2 text-xs font-medium text-[var(--accent)] shrink-0"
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
