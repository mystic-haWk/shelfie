import { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { clearAllData, getStorageEstimate } from '../db/database';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import {
  FONT_STACKS,
  READER_THEMES,
  READING_FONT_ORDER,
  TAP_ZONE_ACTION_LABELS,
  TAP_ZONE_PRESETS,
  type ReaderThemeId,
  type TapZoneAction,
  type TapZonePreset,
  type UiThemeMode,
} from '../types';
import { exportBackupJson, importBackupJson } from '../utils/backup';
import { loadAllReadingFonts } from '../utils/fonts';
import { formatBytes, resolveReaderTheme } from '../utils/format';
import { clearCoverCache } from './CoverImage';
import { TapZoneOverlay } from './TapZoneOverlay';

const ZONE_ACTION_ORDER: TapZoneAction[] = [
  'prev',
  'next',
  'menu',
  'scroll-up',
  'scroll-down',
  'none',
];

const PRESET_ORDER: Array<Exclude<TapZonePreset, 'custom'>> = [
  'standard',
  'left-handed',
  'right-next-only',
  'menu-only',
];

function isVolumeKeysSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'shelfieVolumeKeys' in window || navigator.userAgent.includes('ShelfieAndroid');
}

export function SettingsView() {
  const uiTheme = useSettingsStore((s) => s.uiTheme);
  const amoledDark = useSettingsStore((s) => s.amoledDark);
  const tapZoneConfig = useSettingsStore((s) => s.tapZoneConfig);
  const liteMode = useSettingsStore((s) => s.liteMode);
  const readerSettings = useSettingsStore((s) => s.readerSettings);
  const setUiTheme = useSettingsStore((s) => s.setUiTheme);
  const setAmoledDark = useSettingsStore((s) => s.setAmoledDark);
  const applyTapZonePreset = useSettingsStore((s) => s.applyTapZonePreset);
  const updateTapZoneConfig = useSettingsStore((s) => s.updateTapZoneConfig);
  const resetTapZoneConfig = useSettingsStore((s) => s.resetTapZoneConfig);
  const setLiteMode = useSettingsStore((s) => s.setLiteMode);
  const updateReaderSettings = useSettingsStore((s) => s.updateReaderSettings);
  const resetReaderSettings = useSettingsStore((s) => s.resetReaderSettings);

  const pushToast = useUiStore((s) => s.pushToast);
  const bumpLibraryVersion = useUiStore((s) => s.bumpLibraryVersion);
  const appIsDark = useUiStore((s) => s.appIsDark);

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
                <div className="text-sm font-medium text-[var(--ink)]">AMOLED true black</div>
                <div className="text-xs text-[var(--muted)]">
                  Auto dark mode uses Night (true black) when on, or Dusk (dark gray) when off.
                </div>
              </div>
              <input
                type="checkbox"
                checked={amoledDark}
                onChange={(e) => setAmoledDark(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)] shrink-0"
              />
            </label>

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

        {/* Reading -> Tap zones */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium text-[var(--muted)]">Reading · Tap zones</h2>
            <button
              type="button"
              onClick={() => {
                resetTapZoneConfig();
                pushToast('Tap zones reset to defaults', 'info');
              }}
              className="min-h-[36px] px-2 flex items-center gap-1 text-xs font-medium text-[var(--accent)]"
            >
              <RotateCcw size={13} />
              <span>Reset to defaults</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 space-y-5">
            {/* Live phone preview diagram */}
            <div className="flex flex-col items-center">
              <div className="w-[180px] h-[250px] rounded-[20px] border-2 border-[var(--ink)] bg-[var(--bg)] p-1.5 relative">
                <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--hairline)]" aria-hidden="true" />
                <div className="w-full h-[calc(100%-8px)] relative overflow-hidden rounded-[14px] border border-[var(--hairline)]">
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 p-3 flex flex-col gap-1.5 opacity-25 pointer-events-none"
                  >
                    <div className="h-1.5 w-3/4 rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-full rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-5/6 rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-full rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-2/3 rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-full rounded bg-[var(--muted)] mt-2" />
                    <div className="h-1.5 w-4/5 rounded bg-[var(--muted)]" />
                    <div className="h-1.5 w-full rounded bg-[var(--muted)]" />
                  </div>
                  <TapZoneOverlay variant="preview" config={tapZoneConfig} />
                </div>
              </div>
              <p className="mt-2 text-[12px] text-[var(--muted)] text-center tabular-nums">
                {tapZoneConfig.invertZones ? 'Mirrored preview' : 'Live preview'} · Center{' '}
                {Math.max(0, 100 - tapZoneConfig.leftWidth - tapZoneConfig.rightWidth)}%
              </p>
            </div>

            {/* Presets */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--muted)]">Preset</div>
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg)] divide-y divide-[var(--hairline)]">
                {PRESET_ORDER.map((presetId) => {
                  const def = TAP_ZONE_PRESETS[presetId];
                  const active = tapZoneConfig.preset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => applyTapZonePreset(presetId)}
                      className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--ink)]">{def.label}</div>
                        <div className="text-xs text-[var(--muted)]">{def.description}</div>
                      </div>
                      <span
                        className="w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center"
                        style={{ borderColor: active ? 'var(--accent)' : 'var(--hairline)' }}
                      >
                        {active && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Zone width sliders (15%–45% each) */}
            <div className="space-y-3 pt-1 border-t border-[var(--hairline)]">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Left zone width</span>
                  <span className="tabular-nums text-[var(--ink)]">{tapZoneConfig.leftWidth}%</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={15}
                  max={45}
                  step={1}
                  value={Math.max(15, Math.min(45, tapZoneConfig.leftWidth))}
                  onChange={(e) => {
                    const nextLeft = parseInt(e.target.value, 10);
                    const clampedRight = Math.min(45, Math.max(15, tapZoneConfig.rightWidth));
                    updateTapZoneConfig({
                      preset: 'custom',
                      leftWidth: nextLeft,
                      rightWidth: clampedRight,
                    });
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Right zone width</span>
                  <span className="tabular-nums text-[var(--ink)]">{tapZoneConfig.rightWidth}%</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={15}
                  max={45}
                  step={1}
                  value={Math.max(15, Math.min(45, tapZoneConfig.rightWidth))}
                  onChange={(e) => {
                    const nextRight = parseInt(e.target.value, 10);
                    const clampedLeft = Math.min(45, Math.max(15, tapZoneConfig.leftWidth));
                    updateTapZoneConfig({
                      preset: 'custom',
                      leftWidth: clampedLeft,
                      rightWidth: nextRight,
                    });
                  }}
                />
              </div>
            </div>

            {/* Per-zone action dropdowns */}
            <div className="space-y-2.5 pt-1 border-t border-[var(--hairline)]">
              <div className="text-xs font-medium text-[var(--muted)]">Zone actions</div>
              {(
                [
                  { key: 'leftAction', label: 'Left zone' },
                  { key: 'centerAction', label: 'Center zone' },
                  { key: 'rightAction', label: 'Right zone' },
                ] as Array<{
                  key: 'leftAction' | 'centerAction' | 'rightAction';
                  label: string;
                }>
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 min-h-[44px]"
                >
                  <span className="text-sm text-[var(--ink)]">{label}</span>
                  <select
                    value={tapZoneConfig[key]}
                    onChange={(e) =>
                      updateTapZoneConfig({
                        preset: 'custom',
                        [key]: e.target.value as TapZoneAction,
                      })
                    }
                    className="min-h-[44px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {ZONE_ACTION_ORDER.map((action) => (
                      <option key={action} value={action}>
                        {TAP_ZONE_ACTION_LABELS[action]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {/* Toggles */}
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              <label className="flex items-center justify-between gap-4 min-h-[52px] py-2">
                <div>
                  <div className="text-sm font-medium text-[var(--ink)]">Swipe to turn pages</div>
                  <div className="text-xs text-[var(--muted)]">
                    Horizontal swipes turn pages in paginated mode.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={tapZoneConfig.swipeEnabled}
                  onChange={(e) => updateTapZoneConfig({ swipeEnabled: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 min-h-[52px] py-2">
                <div>
                  <div className="text-sm font-medium text-[var(--ink)]">Invert tap zones</div>
                  <div className="text-xs text-[var(--muted)]">
                    Mirrors left and right zones. Right-to-left books still flip automatically.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={tapZoneConfig.invertZones}
                  onChange={(e) => updateTapZoneConfig({ invertZones: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 min-h-[52px] py-2">
                <div>
                  <div className="text-sm font-medium text-[var(--ink)]">
                    Show zones briefly when opening a book
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    Briefly highlights the three tap zones each time you open a book.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={tapZoneConfig.showZonesBriefly}
                  onChange={(e) => updateTapZoneConfig({ showZonesBriefly: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)] shrink-0"
                />
              </label>

              {isVolumeKeysSupported() && (
                <label className="flex items-center justify-between gap-4 min-h-[52px] py-2">
                  <div>
                    <div className="text-sm font-medium text-[var(--ink)]">Volume keys turn pages</div>
                    <div className="text-xs text-[var(--muted)]">
                      Use hardware volume buttons to advance or go back.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={tapZoneConfig.volumeKeysEnabled}
                    onChange={(e) => updateTapZoneConfig({ volumeKeysEnabled: e.target.checked })}
                    className="h-5 w-5 accent-[var(--accent)] shrink-0"
                  />
                </label>
              )}
            </div>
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
              <div className="grid grid-cols-5 gap-2">
                {(() => {
                  const autoTheme = resolveReaderTheme(
                    { ...readerSettings, theme: 'auto' },
                    { appIsDark, amoledDark }
                  );
                  const active = readerSettings.theme === 'auto';
                  return (
                    <button
                      type="button"
                      onClick={() => updateReaderSettings({ theme: 'auto' })}
                      className="min-h-[44px] rounded-xl border-2 text-xs font-medium"
                      style={{
                        backgroundColor: autoTheme.bg,
                        color: autoTheme.fg,
                        borderColor: active ? 'var(--accent)' : autoTheme.hairline,
                      }}
                    >
                      Auto
                    </button>
                  );
                })()}
                {(['paper', 'sepia', 'dusk', 'night'] as Array<
                  Exclude<ReaderThemeId, 'auto' | 'custom'>
                >).map((id) => {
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
                })}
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
