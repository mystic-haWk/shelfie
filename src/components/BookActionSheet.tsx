import { useEffect, useState } from 'react';
import { Check, FolderPlus, Trash2, X } from 'lucide-react';
import { saveCollection } from '../db/database';
import type { BookRecord, CollectionRecord } from '../types';
import { createId, formatBytes, formatLabel, formatPercent } from '../utils/format';
import { registerBackHandler } from '../utils/backHandler';
import { CoverImage } from './CoverImage';

interface BookActionSheetProps {
  book: BookRecord | null;
  collections: CollectionRecord[];
  onClose: () => void;
  onToggleCollection: (book: BookRecord, collectionId: string) => void;
  onToggleFinished: (book: BookRecord) => void;
  onDelete: (book: BookRecord) => void;
  onCollectionCreated: (col: CollectionRecord) => void;
}

export function BookActionSheet({
  book,
  collections,
  onClose,
  onToggleCollection,
  onToggleFinished,
  onDelete,
  onCollectionCreated,
}: BookActionSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [showNewCol, setShowNewCol] = useState(false);

  useEffect(() => {
    if (!book) return;
    setConfirmDelete(false);
    setShowNewCol(false);
    setNewColName('');
    return registerBackHandler(() => {
      onClose();
      return true;
    }, 30);
  }, [book, onClose]);

  if (!book) return null;

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    const col: CollectionRecord = {
      id: createId(),
      name: trimmed,
      createdAt: Date.now(),
    };
    await saveCollection(col);
    onCollectionCreated(col);
    onToggleCollection(book, col.id);
    setNewColName('');
    setShowNewCol(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 anim-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Actions for ${book.title}`}
    >
      <div
        className="w-full max-w-lg rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--hairline)]" />

        {/* Book header */}
        <div className="flex items-center gap-3 px-4 pt-3 pb-4 border-b border-[var(--hairline)]">
          <div className="w-12 shrink-0">
            <CoverImage book={book} compact />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-book text-[16px] font-semibold leading-snug text-[var(--ink)] truncate">
              {book.title}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--muted)] truncate">{book.author}</p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)] tabular-nums">
              {formatLabel(book.format)} · {formatBytes(book.fileSize)} ·{' '}
              {book.isFinished ? 'Finished' : formatPercent(book.progress)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--muted)]"
          >
            <X size={20} />
          </button>
        </div>

        {/* Collections */}
        <div className="px-4 py-3 border-b border-[var(--hairline)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[var(--muted)]">Collections</span>
            <button
              type="button"
              onClick={() => setShowNewCol((v) => !v)}
              className="min-h-[36px] px-2 flex items-center gap-1.5 text-xs font-medium text-[var(--accent)]"
            >
              <FolderPlus size={14} />
              <span>New collection</span>
            </button>
          </div>

          {showNewCol && (
            <form onSubmit={handleCreateCollection} className="mb-3 flex gap-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Collection name"
                autoFocus
                className="allow-select flex-1 min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium whitespace-nowrap"
              >
                Add
              </button>
            </form>
          )}

          {collections.length === 0 && !showNewCol ? (
            <p className="text-xs text-[var(--muted)] py-1">No collections yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto quiet-scroll">
              {collections.map((col) => {
                const selected = book.collectionIds.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => onToggleCollection(book, col.id)}
                    className="min-h-[40px] px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                    style={{
                      borderColor: selected ? 'var(--accent)' : 'var(--hairline)',
                      backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg)',
                      color: selected ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    {selected && <Check size={13} />}
                    <span>{col.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-4 pt-2 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              onToggleFinished(book);
              onClose();
            }}
            className="min-h-[48px] w-full flex items-center justify-between px-3 rounded-xl text-sm font-medium text-[var(--ink)] active:bg-[var(--surface-alt)]"
          >
            <span>{book.isFinished ? 'Mark as unread' : 'Mark as finished'}</span>
            <Check size={18} className={book.isFinished ? 'text-[var(--accent)]' : 'text-[var(--muted)]'} />
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[48px] w-full flex items-center justify-between px-3 rounded-xl text-sm font-medium text-[var(--danger)] active:bg-[var(--danger-soft)]"
            >
              <span>Remove from Shelfie</span>
              <Trash2 size={18} />
            </button>
          ) : (
            <div className="mt-1 rounded-xl border border-[var(--danger)] bg-[var(--danger-soft)] p-3 flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--ink)]">
                Delete this book file and its notes?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-[var(--ink)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(book);
                    onClose();
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-[var(--danger)] text-[var(--accent-ink)] text-xs font-medium"
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
