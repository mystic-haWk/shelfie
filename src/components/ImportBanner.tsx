import { memo } from 'react';
import { X } from 'lucide-react';
import { useUiStore } from '../store/useUiStore';

export const ImportBanner = memo(function ImportBanner() {
  const importStatus = useUiStore((s) => s.importStatus);
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);
  const storageWarning = useUiStore((s) => s.storageWarning);
  const setStorageWarning = useUiStore((s) => s.setStorageWarning);

  return (
    <>
      {storageWarning && (
        <div
          role="alert"
          className="fixed left-4 right-4 z-40 mx-auto max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] flex items-start gap-3 anim-fade"
          style={{ top: 'calc(var(--safe-top) + 4.5rem)' }}
        >
          <p className="flex-1 m-0">{storageWarning}</p>
          <button
            type="button"
            onClick={() => setStorageWarning(null)}
            aria-label="Dismiss storage notice"
            className="min-h-11 min-w-11 -mr-2 -my-1.5 flex items-center justify-center text-[var(--muted)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {importStatus && importStatus.active && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 z-40 mx-auto max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3.5 anim-toast"
          style={{ bottom: 'calc(var(--safe-bottom) + 4.5rem)' }}
        >
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-[var(--ink)] truncate">
              Importing {importStatus.fileName}
            </span>
            <span className="tabular-nums text-[var(--muted)] shrink-0">
              {importStatus.current} / {importStatus.total}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{
                transformOrigin: 'left center',
                transform: `scaleX(${Math.max(0.05, importStatus.current / Math.max(1, importStatus.total))})`,
              }}
            />
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div
          className="fixed left-4 right-4 z-50 mx-auto max-w-md flex flex-col gap-2 pointer-events-none"
          style={{
            bottom: importStatus?.active
              ? 'calc(var(--safe-bottom) + 8.5rem)'
              : 'calc(var(--safe-bottom) + 4.5rem)',
          }}
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto rounded-xl border bg-[var(--surface)] px-4 py-3 text-sm leading-snug text-[var(--ink)] flex items-center justify-between gap-3 anim-toast"
              style={{
                borderColor: toast.tone === 'error' ? 'var(--danger)' : 'var(--hairline)',
              }}
            >
              <span className="flex-1 min-w-0 break-words">{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss message"
                className="min-h-10 min-w-10 -mr-2 flex items-center justify-center text-[var(--muted)] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
});
