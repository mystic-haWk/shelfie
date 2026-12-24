import { Component, Suspense, lazy, useEffect, type ReactNode } from 'react';
import { BottomNav } from './components/BottomNav';
import { ImportBanner } from './components/ImportBanner';
import { LibraryView } from './components/LibraryView';
import { ensureStorageReady } from './db/database';
import { useSettingsStore } from './store/useSettingsStore';
import { useUiStore } from './store/useUiStore';
import { handleBackNavigation, registerBackHandler } from './utils/backHandler';
import { resolveReaderTheme } from './utils/format';

// Lazy-load heavy views so initial library shell stays lean on budget Android phones
const ReaderView = lazy(() =>
  import('./components/ReaderView').then((m) => ({ default: m.ReaderView }))
);
const SearchView = lazy(() =>
  import('./components/SearchView').then((m) => ({ default: m.SearchView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected error.' };
  }

  componentDidCatch(error: Error) {
    console.error('Shelfie error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-full flex flex-col items-center justify-center p-6 text-center bg-[var(--bg)] text-[var(--ink)]">
          <h1 className="font-book text-xl font-semibold mb-2">Something went wrong</h1>
          <p className="text-sm text-[var(--muted)] max-w-sm mb-5">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-12 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-medium"
          >
            Reload Shelfie
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function ViewFallback() {
  return (
    <div className="min-h-full flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--muted)]">
      Loading…
    </div>
  );
}

export default function App() {
  const uiTheme = useSettingsStore((s) => s.uiTheme);
  const uiScale = useSettingsStore((s) => s.uiScale);
  const amoledDark = useSettingsStore((s) => s.amoledDark);
  const readerSettings = useSettingsStore((s) => s.readerSettings);
  const liteMode = useSettingsStore((s) => s.liteMode);
  const activeNav = useUiStore((s) => s.activeNav);
  const activeBookId = useUiStore((s) => s.activeBookId);
  const appIsDark = useUiStore((s) => s.appIsDark);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const setStorageWarning = useUiStore((s) => s.setStorageWarning);
  const setAppIsDark = useUiStore((s) => s.setAppIsDark);

  // Sync light/dark theme class on <html> and reactive appIsDark flag
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = uiTheme === 'dark' || (uiTheme === 'system' && Boolean(mq?.matches));
      document.documentElement.classList.toggle('dark', dark);
      setAppIsDark(dark);
    };
    apply();
    if (uiTheme === 'system' && mq) {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [uiTheme, setAppIsDark]);

  const fallbackReaderTheme = resolveReaderTheme(readerSettings, { appIsDark, amoledDark });

  // Sync Lite mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('lite-mode', liteMode);
  }, [liteMode]);

  // Sync Interface size scale attribute on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-ui-scale', uiScale);
  }, [uiScale]);

  // Check IndexedDB availability once on boot
  useEffect(() => {
    ensureStorageReady().then(({ warning }) => {
      if (warning) setStorageWarning(warning);
    });
  }, [setStorageWarning]);

  // Register top-level tab back handler (priority 10)
  useEffect(() => {
    return registerBackHandler(() => {
      if (activeNav !== 'library') {
        setActiveNav('library');
        return true;
      }
      return false;
    }, 10);
  }, [activeNav, setActiveNav]);

  // Guard against accidental unhandled rejections and wire Escape key to single back handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        handleBackNavigation();
      }
    };
    const onUnhandled = (e: PromiseRejectionEvent) => {
      console.warn('Shelfie handled rejection:', e.reason);
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('unhandledrejection', onUnhandled);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('unhandledrejection', onUnhandled);
    };
  }, []);

  return (
    <AppErrorBoundary>
      <div className="min-h-full bg-[var(--bg)] text-[var(--ink)]">
        {/* Main library shell */}
        {!activeBookId && (
          <>
            {activeNav === 'library' && <LibraryView />}
            {activeNav === 'search' && (
              <Suspense fallback={<ViewFallback />}>
                <SearchView />
              </Suspense>
            )}
            {activeNav === 'settings' && (
              <Suspense fallback={<ViewFallback />}>
                <SettingsView />
              </Suspense>
            )}
            <BottomNav />
          </>
        )}

        {/* Full-screen lazy-loaded reader */}
        {activeBookId && (
          <Suspense
            fallback={
              <div
                className="fixed inset-0 z-40 flex items-center justify-center text-sm"
                style={{
                  backgroundColor: fallbackReaderTheme.bg,
                  color: fallbackReaderTheme.muted,
                }}
              >
                Opening book…
              </div>
            }
          >
            <ReaderView bookId={activeBookId} />
          </Suspense>
        )}

        <ImportBanner />
      </div>
    </AppErrorBoundary>
  );
}
