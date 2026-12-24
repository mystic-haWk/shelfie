import { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { clearAllData, getStorageEstimate } from '../db/database';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import {
  FONT_STACKS,
  READER_THEMES,
  READING_FONT_ORDER,
  type ReaderThemeId,
  type TapZonePreset,
  type UiThemeMode,
} from '../types';
import { exportBackupJson, importBackupJson } from '../utils/backup';
import { loadAllReadingFonts } from '../utils/fonts';
import { formatBytes } from '../utils/format';
import { clearCoverCache } from './CoverImage';

export function SettingsView() {
  const uiTheme = useSettingsStore((s) => s.uiTheme);
  const tapZone = useSettingsStore((s) => s.tapZone);
  const liteMode = useSettingsStore((s) => s.liteMode);
  const readerSettings = useSettingsStore((s) => s.readerSettings);
  const setUiTheme = useSettingsStore((s) => s.setUiTheme);
  const setTapZone = useSettingsStore((s) => s.setTapZone);
  const setLiteMode = useSettingsStore((s) => s.setLiteMode);
  const updateReaderSettings = useSettingsStore((s) => s.updateReaderSettings);
  const resetReaderSettings = useSettingsStore((s) => s.resetReaderSettings);

  const pushToast = useUiStore((s) => s.pushToast);
  const bumpLibraryVersion = useUiStore((s) => s.bumpLibraryVersion);

  const [storageInfo, setStorageInfo] = useState<{ usedBytes: number; quotaBytes: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    getStorageEstimate().then(setStorageInfo).catch(() => {});
    loadAllReadingFonts();
  }, []);

  const handleExport = async () => {
    try {
      setBusy(true);
      await exportBackupJson();
      pushToast('Backup exported as JSON', 'success');
    } catch (err) {
      pushToast(
        `Export failed: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setBusy(true);
      const res = await importBackupJson(file);
      bumpLibraryVersion();
      pushToast(
        `Restored ${res.restoredHighlights} highlights, ${res.restoredBookmarks} bookmarks, and ${res.restoredCollections} collections`,
        'success'
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not import backup file.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    try {
      setBusy(true);
      await clearAllData();
      clearCoverCache();
      resetReaderSettings();
      bumpLibraryVersion();
      setConfirmClear(false);
      getStorageEstimate().then(setStorageInfo).catch(() => {});
      pushToast('All local data deleted', 'info');
    } catch (err) {
      pushToast(
        `Could not delete data: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-full bg-[var(--bg)] text-[var(--ink)] ui-no-select"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'calc(var(--safe-bottom) + 88px)',
      }}
    >
      <header className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--bg)] px-4 sm:px-6">
        <div className="mx-auto flex h-14 max-w-3xl items-center">
          <h1 className="font-book text-[24px] font-semibold leading-tight text-[var(--ink)]">Settings</h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-5 space-y-6">
        {/* App appearance */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium text-[var(--muted)]">App appearance</h2>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-4">
            <div>
              <div className="text-sm font-medium text-[var(--ink)] mb-2">Theme</div>
              <div className="grid grid-cols-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                {(
                  [
                    { id: 'system', label: 'System' },
                    { id: 'light', label: 'Light' },
                    { id: 'dark', label: 'Dark' },
                  ] as Array<{ id: UiThemeMode; label: string }>
                ).map(({ id, label }) => {
                  const active = uiTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setUiTheme(id)}
                      className="min-h-[42px] rounded-lg text-xs font-medium"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'transparent',
                        color: active ? 'var(--accent)' : 'var(--muted)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 min-h-[48px] pt-2 border-t border-[var(--hairline)]">
              <div>
                <div className="text-sm font-medium text-[var(--ink)]">Lite mode</div>
                <div className="text-xs text-[var(--muted)]">
                  Turns off animations for smoother reading on older phones.
                </div>
              </div>
              <input
                type="checkbox"
                checked={liteMode}
                onChange={(e) => setLiteMode(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)] shrink-0"
              />
            </label>
          </div>
        </section>

        {/* Tap zones */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium text-[var(--muted)]">Tap zones</h2>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] divide-y divide-[var(--hairline)]">
            {(
              [
                {
                  id: 'standard',
                  title: 'Standard',
                  desc: 'Left turns back, center toggles bars, right advances.',
                },
                {
                  id: 'left-handed',
                  title: 'Left-handed',
                  desc: 'Left advances, center toggles bars, right turns back.',
                },
                {
                  id: 'right-next-only',
                  title: 'Right edge next only',
                  desc: 'Right edge advances; tap anywhere else to toggle bars.',
                },
              ] as Array<{ id: TapZonePreset; title: string; desc: string }>
            ).map((opt) => {
              const active = tapZone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTapZone(opt.id)}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--ink)]">{opt.title}</div>
                    <div className="text-xs text-[var(--muted)]">{opt.desc}</div>
                  </div>
                  <span
                    className="w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                    }}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Default reader settings */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium text-[var(--muted)]">Default reader settings</h2>
            <button
              type="button"
              onClick={() => {
                resetReaderSettings();
                pushToast('Reader defaults reset', 'info');
              }}
              className="min-h-[36px] px-2 flex items-center gap-1 text-xs font-medium text-[var(--accent)]"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          </div>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-4">
            <div>
              <div className="text-xs font-medium text-[var(--muted)] mb-2">Reading theme</div>
              <div className="grid grid-cols-4 gap-2">
                {(['paper', 'sepia', 'dusk', 'night'] as Array<Exclude<ReaderThemeId, 'custom'>>).map(
                  (id) => {
                    const t = READER_THEMES[id];
                    const active = readerSettings.theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateReaderSettings({ theme: id })}
                        className="min-h-[44px] rounded-xl border-2 text-xs font-medium"
                        style={{
                          backgroundColor: t.bg,
                          color: t.fg,
                          borderColor: active ? 'var(--accent)' : t.hairline,
                        }}
                      >
                        {t.label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Font</div>
                <div className="flex flex-col gap-1.5">
                  {READING_FONT_ORDER.map((id) => {
                    const active = readerSettings.fontFamily === id;
                    const entry = FONT_STACKS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateReaderSettings({ fontFamily: id })}
                        className="min-h-[44px] w-full rounded-xl border px-3.5 flex items-center justify-between text-left"
                        style={{
                          borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg)',
                          color: active ? 'var(--accent)' : 'var(--ink)',
                          fontFamily: entry.css,
                        }}
                      >
                        <span className="text-[16px] font-medium leading-none">{entry.label}</span>
                        {active && (
                          <span
                            className="text-[12px] font-normal"
                            style={{ fontFamily: 'var(--font-ui)' }}
                          >
                            Default
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Flow</div>
                <div className="grid grid-cols-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg)] p-1">
                  {(['paginated', 'scrolled'] as const).map((flow) => {
                    const active = readerSettings.flow === flow;
                    return (
                      <button
                        key={flow}
                        type="button"
                        onClick={() => updateReaderSettings({ flow })}
                        className="min-h-[32px] rounded-md text-xs font-medium"
                        style={{
                          backgroundColor: active ? 'var(--surface)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        {flow === 'paginated' ? 'Pages' : 'Scroll'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-[var(--muted)]">Default font size</span>
                <span className="tabular-nums text-[var(--ink)]">{readerSettings.fontSize} px</span>
              </div>
              <input
                type="range"
                className="shelfie-range"
                min={14}
                max={32}
                step={1}
                value={readerSettings.fontSize}
                onChange={(e) => updateReaderSettings({ fontSize: parseInt(e.target.value, 10) })}
              />
            </div>
          </div>
        </section>

        {/* Backup & storage */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium text-[var(--muted)]">Backup & local storage</h2>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-3">
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-hidden="true"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="min-h-[46px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-sm font-medium text-[var(--ink)] flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download size={16} />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => importRef.current?.click()}
                className="min-h-[46px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-sm font-medium text-[var(--ink)] flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Upload size={16} />
                <span>Import JSON</span>
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Backups include settings, collections, reading progress, bookmarks, and highlights. Book files stay on your device.
              {storageInfo && storageInfo.usedBytes > 0 && (
                <span className="block mt-1 tabular-nums">
                  Local storage used: {formatBytes(storageInfo.usedBytes)}
                  {storageInfo.quotaBytes > 0 ? ` of ${formatBytes(storageInfo.quotaBytes)}` : ''}
                </span>
              )}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
            {!confirmClear ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] w-full flex items-center justify-between text-sm font-medium text-[var(--danger)]"
              >
                <span>Delete all data</span>
                <Trash2 size={18} />
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[var(--ink)]">
                  This permanently deletes all imported books, covers, bookmarks, highlights, and collections from this browser.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[40px] px-4 rounded-lg text-xs font-medium text-[var(--ink)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteAll}
                    className="min-h-[40px] px-4 rounded-lg bg-[var(--danger)] text-[var(--accent-ink)] text-xs font-medium"
                  >
                    Delete everything
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <p className="pt-2 text-center text-xs text-[var(--muted)]">
          Shelfie stores your library locally in this browser with no account or server.
        </p>
      </main>
    </div>
  );
}
