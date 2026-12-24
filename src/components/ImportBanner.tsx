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
          className="fixed left-3 right-3 z-40 mx-auto max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-xs leading-relaxed text-[var(--ink)] flex items-start gap-3 anim-fade"
          style={{ top: 'calc(var(--safe-top) + 64px)' }}
        >
          <p className="flex-1 m-0">{storageWarning}</p>
          <button
            type="button"
            onClick={() => setStorageWarning(null)}
            aria-label="Dismiss storage notice"
            className="min-h-[36px] min-w-[36px] -mr-2 -my-1 flex items-center justify-center text-[var(--muted)]"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {importStatus && importStatus.active && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 right-3 z-40 mx-auto max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 anim-toast"
          style={{ bottom: 'calc(var(--safe-bottom) + 68px)' }}
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-[var(--ink)] truncate">
              Importing {importStatus.fileName}
            </span>
            <span className="tabular-nums text-[var(--muted)] shrink-0">
              {importStatus.current} / {importStatus.total}
            </span>
          </div>
          <div className="mt-2 h-1 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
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
          className="fixed left-3 right-3 z-50 mx-auto max-w-md flex flex-col gap-2 pointer-events-none"
          style={{
            bottom: importStatus?.active
              ? 'calc(var(--safe-bottom) + 128px)'
              : 'calc(var(--safe-bottom) + 68px)',
          }}
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto rounded-xl border bg-[var(--surface)] px-4 py-2.5 text-xs leading-snug text-[var(--ink)] flex items-center justify-between gap-3 anim-toast"
              style={{
                borderColor: toast.tone === 'error' ? 'var(--danger)' : 'var(--hairline)',
              }}
            >
              <span className="flex-1">{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss message"
                className="min-h-[32px] min-w-[32px] -mr-2 flex items-center justify-center text-[var(--muted)] shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
});
