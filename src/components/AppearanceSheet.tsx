import { useEffect } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_READER_SETTINGS,
  FONT_STACKS,
  READER_THEMES,
  READING_FONT_ORDER,
  type ReaderSettings,
  type ReaderThemeId,
} from '../types';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUiStore } from '../store/useUiStore';
import { resolveReaderTheme } from '../utils/format';
import { loadAllReadingFonts } from '../utils/fonts';
import { registerBackHandler } from '../utils/backHandler';
import { isWakeLockSupported } from '../utils/wakeLock';

interface AppearanceSheetProps {
  open: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  onReset?: () => void;
  isPdf: boolean;
  isFixedLayout: boolean;
}

const MANUAL_THEME_ORDER: Array<Exclude<ReaderThemeId, 'auto' | 'custom'>> = [
  'paper',
  'sepia',
  'dusk',
  'night',
];

export function AppearanceSheet({
  open,
  onClose,
  settings,
  onChange,
  onReset,
  isPdf,
  isFixedLayout,
}: AppearanceSheetProps) {
  const appIsDark = useUiStore((s) => s.appIsDark);
  const amoledDark = useSettingsStore((s) => s.amoledDark);

  useEffect(() => {
    if (!open) return;
    loadAllReadingFonts();
    return registerBackHandler(() => {
      onClose();
      return true;
    }, 30);
  }, [open, onClose]);

  if (!open) return null;

  const autoResolved = resolveReaderTheme({ ...settings, theme: 'auto' }, { appIsDark, amoledDark });
  const hideTypography = isPdf || isFixedLayout;
  const wakeSupported = isWakeLockSupported();

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else {
      onChange({ ...DEFAULT_READER_SETTINGS });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 anim-fade"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="w-full max-w-lg max-h-[68dvh] flex flex-col rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--hairline)] shrink-0" />

        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--hairline)] shrink-0">
          <h2 className="text-[15px] font-semibold text-[var(--ink)]">Appearance</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[var(--muted)]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto quiet-scroll px-4 py-4 space-y-5">
          {/* 1. Theme */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--muted)]">Theme</span>
              {settings.theme === 'auto' && (
                <span className="text-[11px] text-[var(--muted)]">
                  Matching app ({autoResolved.label})
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {/* Auto (match app) */}
              <button
                type="button"
                onClick={() => onChange({ theme: 'auto' })}
                aria-pressed={settings.theme === 'auto'}
                className="relative min-h-[52px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: autoResolved.bg,
                  color: autoResolved.fg,
                  borderColor: settings.theme === 'auto' ? 'var(--accent)' : autoResolved.hairline,
                }}
              >
                {settings.theme === 'auto' && (
                  <span
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center bg-[var(--accent)] text-[var(--accent-ink)]"
                    aria-hidden="true"
                  >
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
                <span className="font-book text-sm leading-none">Aa</span>
                <span>Auto</span>
              </button>

              {MANUAL_THEME_ORDER.map((id) => {
                const t = READER_THEMES[id];
                const selected = settings.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChange({ theme: id })}
                    aria-pressed={selected}
                    className="relative min-h-[52px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: t.bg,
                      color: t.fg,
                      borderColor: selected ? 'var(--accent)' : t.hairline,
                    }}
                  >
                    {selected && (
                      <span
                        className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center bg-[var(--accent)] text-[var(--accent-ink)]"
                        aria-hidden="true"
                      >
                        <Check size={10} strokeWidth={3} />
                      </span>
                    )}
                    <span className="font-book text-sm leading-none">Aa</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onChange({ theme: 'custom' })}
                aria-pressed={settings.theme === 'custom'}
                className="relative min-h-[52px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: settings.customBg,
                  color: settings.customFg,
                  borderColor: settings.theme === 'custom' ? 'var(--accent)' : 'var(--hairline)',
                }}
              >
                {settings.theme === 'custom' && (
                  <span
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center bg-[var(--accent)] text-[var(--accent-ink)]"
                    aria-hidden="true"
                  >
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
                <span className="font-book text-sm leading-none">Aa</span>
                <span>Custom</span>
              </button>
            </div>

            {settings.theme === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3 min-h-[44px] text-xs text-[var(--ink)]">
                  <span>Background</span>
                  <input
                    type="color"
                    value={settings.customBg}
                    onChange={(e) => onChange({ customBg: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3 min-h-[44px] text-xs text-[var(--ink)]">
                  <span>Text</span>
                  <input
                    type="color"
                    value={settings.customFg}
                    onChange={(e) => onChange({ customFg: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>
            )}
          </div>

          {hideTypography ? (
            <p className="rounded-xl border border-[var(--hairline)] bg-[var(--bg)] px-3.5 py-2.5 text-xs text-[var(--muted)]">
              {isPdf
                ? 'Text options are not available for PDFs'
                : 'Text options are not available for fixed-layout books'}
            </p>
          ) : (
            <div className="space-y-4">
              {/* 2. Font size: A- / A+ + slider */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[var(--muted)]">Font size</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.fontSize} px</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })}
                    className="min-h-[44px] min-w-[52px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-sm font-semibold text-[var(--ink)] shrink-0"
                    aria-label="Decrease font size"
                  >
                    A−
                  </button>
                  <input
                    type="range"
                    aria-label="Font size"
                    className="shelfie-range flex-1"
                    min={14}
                    max={32}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) => onChange({ fontSize: parseInt(e.target.value, 10) })}
                  />
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.min(32, settings.fontSize + 1) })}
                    className="min-h-[44px] min-w-[52px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-base font-semibold text-[var(--ink)] shrink-0"
                    aria-label="Increase font size"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* 3. Font family */}
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Font family</div>
                <div className="flex flex-col gap-1.5">
                  {READING_FONT_ORDER.map((id) => {
                    const active = settings.fontFamily === id;
                    const entry = FONT_STACKS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChange({ fontFamily: id })}
                        aria-pressed={active}
                        className="min-h-[46px] w-full rounded-xl border px-3.5 flex items-center justify-between text-left"
                        style={{
                          fontFamily: entry.css,
                          borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg)',
                          color: active ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        <span className="text-[16px] font-medium leading-none">{entry.label}</span>
                        {active && (
                          <span
                            className="text-[12px] font-normal"
                            style={{ fontFamily: 'var(--font-ui)' }}
                          >
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Line spacing, Letter spacing, Paragraph spacing */}
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--muted)]">Line spacing</span>
                    <span className="tabular-nums text-[var(--ink)]">{settings.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Line spacing"
                    className="shelfie-range"
                    min={1.2}
                    max={2.2}
                    step={0.05}
                    value={settings.lineHeight}
                    onChange={(e) => onChange({ lineHeight: parseFloat(e.target.value) })}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--muted)]">Letter spacing</span>
                    <span className="tabular-nums text-[var(--ink)]">
                      {settings.letterSpacing.toFixed(2)} em
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Letter spacing"
                    className="shelfie-range"
                    min={-0.02}
                    max={0.14}
                    step={0.01}
                    value={settings.letterSpacing}
                    onChange={(e) => onChange({ letterSpacing: parseFloat(e.target.value) })}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--muted)]">Paragraph spacing</span>
                    <span className="tabular-nums text-[var(--ink)]">
                      {settings.paragraphSpacing.toFixed(2)} em
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Paragraph spacing"
                    className="shelfie-range"
                    min={0.2}
                    max={1.8}
                    step={0.1}
                    value={settings.paragraphSpacing}
                    onChange={(e) => onChange({ paragraphSpacing: parseFloat(e.target.value) })}
                  />
                </div>
              </div>

              {/* 5. Margins */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Margins</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.marginX} px</span>
                </div>
                <input
                  type="range"
                  aria-label="Margins"
                  className="shelfie-range"
                  min={12}
                  max={48}
                  step={2}
                  value={settings.marginX}
                  onChange={(e) => onChange({ marginX: parseInt(e.target.value, 10) })}
                />
              </div>

              {/* 6. Text alignment: Left / Justify */}
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Text alignment</div>
                <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                  {([false, true] as const).map((isJustify) => {
                    const active = settings.justify === isJustify;
                    return (
                      <button
                        key={String(isJustify)}
                        type="button"
                        onClick={() => onChange({ justify: isJustify })}
                        aria-pressed={active}
                        className="min-h-[40px] rounded-lg text-xs font-medium"
                        style={{
                          backgroundColor: active ? 'var(--surface)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        {isJustify ? 'Justify' : 'Left'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 7. Hyphenation toggle */}
              <label className="flex items-center justify-between gap-3 min-h-[48px] px-1">
                <span className="text-sm font-medium text-[var(--ink)]">Hyphenation</span>
                <input
                  type="checkbox"
                  checked={settings.hyphenate}
                  onChange={(e) => onChange({ hyphenate: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
              </label>
            </div>
          )}

          {/* 8. Reading mode: Paginated / Scroll */}
          <div className="pt-2 border-t border-[var(--hairline)] space-y-4">
            <div>
              <div className="text-xs font-medium text-[var(--muted)] mb-2">Reading mode</div>
              <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                {(['paginated', 'scrolled'] as const).map((flow) => {
                  const active = settings.flow === flow;
                  return (
                    <button
                      key={flow}
                      type="button"
                      onClick={() => onChange({ flow })}
                      aria-pressed={active}
                      className="min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'transparent',
                        color: active ? 'var(--accent)' : 'var(--muted)',
                      }}
                    >
                      {flow === 'paginated' ? 'Paginated' : 'Scroll'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 9. Page animation: None / Slide */}
            {!isPdf && (
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Page animation</div>
                <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                  {(['none', 'slide'] as const).map((anim) => {
                    const active = settings.pageAnimation === anim;
                    return (
                      <button
                        key={anim}
                        type="button"
                        onClick={() => onChange({ pageAnimation: anim })}
                        aria-pressed={active}
                        className="min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--surface)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        {anim === 'slide' ? 'Slide' : 'None'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 10. Brightness slider & Keep screen on toggle */}
          <div className="pt-2 border-t border-[var(--hairline)] space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-[var(--muted)]">Brightness</span>
                <span className="tabular-nums text-[var(--ink)]">
                  {Math.round(settings.brightness * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Brightness"
                className="shelfie-range"
                min={0.3}
                max={1}
                step={0.05}
                value={settings.brightness}
                onChange={(e) => onChange({ brightness: parseFloat(e.target.value) })}
              />
            </div>

            <label className="flex items-center justify-between gap-3 min-h-[48px] px-1">
              <div>
                <div className="text-sm font-medium text-[var(--ink)]">Keep screen on</div>
                <div className="text-[11px] text-[var(--muted)]">
                  {wakeSupported
                    ? 'Prevents sleep while reading.'
                    : 'Not supported by this browser.'}
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!wakeSupported}
                checked={settings.keepScreenOn && wakeSupported}
                onChange={(e) => onChange({ keepScreenOn: e.target.checked })}
                className="h-5 w-5 accent-[var(--accent)]"
              />
            </label>
          </div>

          {/* 11. Reset to defaults */}
          <div className="pt-2 border-t border-[var(--hairline)]">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[46px] w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-sm font-medium text-[var(--ink)] flex items-center justify-center gap-2"
            >
              <RotateCcw size={15} />
              <span>Reset to defaults</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
