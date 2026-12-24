import { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  FONT_STACKS,
  READER_THEMES,
  READING_FONT_ORDER,
  type ReaderSettings,
  type ReaderThemeId,
} from '../types';
import { resolveReaderTheme } from '../utils/format';
import { loadAllReadingFonts } from '../utils/fonts';
import { registerBackHandler } from '../utils/backHandler';
import { isWakeLockSupported } from '../utils/wakeLock';

interface AppearanceSheetProps {
  open: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  isPdf: boolean;
  isFixedLayout: boolean;
}

const THEME_ORDER: Array<Exclude<ReaderThemeId, 'custom'>> = ['paper', 'sepia', 'dusk', 'night'];

export function AppearanceSheet({
  open,
  onClose,
  settings,
  onChange,
  isPdf,
  isFixedLayout,
}: AppearanceSheetProps) {
  useEffect(() => {
    if (!open) return;
    loadAllReadingFonts();
    return registerBackHandler(() => {
      onClose();
      return true;
    }, 30);
  }, [open, onClose]);

  if (!open) return null;

  const activeTheme = resolveReaderTheme(settings);
  const hideTypography = isPdf || isFixedLayout;
  const wakeSupported = isWakeLockSupported();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 anim-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="w-full max-w-lg max-h-[84dvh] flex flex-col rounded-t-2xl border-t border-[var(--hairline)] bg-[var(--surface)] anim-sheet ui-no-select"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--hairline)] shrink-0" />

        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--hairline)] shrink-0">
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
          {/* Live sample preview */}
          {!hideTypography && (
            <div
              className="rounded-xl border p-3.5 overflow-hidden"
              style={{
                backgroundColor: activeTheme.bg,
                color: activeTheme.fg,
                borderColor: activeTheme.hairline,
                fontFamily: (FONT_STACKS[settings.fontFamily] ?? FONT_STACKS.literata).css,
                fontSize: `${Math.min(24, settings.fontSize)}px`,
                lineHeight: settings.lineHeight,
                letterSpacing: `${settings.letterSpacing}em`,
                textAlign: settings.justify ? 'justify' : 'left',
              }}
            >
              <p className="m-0">
                Reading settles the noise of the day into a quiet rhythm of line and pause.
              </p>
            </div>
          )}

          {/* Themes */}
          <div>
            <div className="text-xs font-medium text-[var(--muted)] mb-2">Theme</div>
            <div className="grid grid-cols-5 gap-2">
              {THEME_ORDER.map((id) => {
                const t = READER_THEMES[id];
                const selected = settings.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChange({ theme: id })}
                    className="min-h-[54px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: t.bg,
                      color: t.fg,
                      borderColor: selected ? 'var(--accent)' : t.hairline,
                    }}
                  >
                    <span className="font-book text-sm leading-none">Aa</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onChange({ theme: 'custom' })}
                className="min-h-[54px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: settings.customBg,
                  color: settings.customFg,
                  borderColor: settings.theme === 'custom' ? 'var(--accent)' : 'var(--hairline)',
                }}
              >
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

            {isPdf && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                Dark themes apply a smart invert filter to PDF pages for comfortable night reading.
              </p>
            )}
          </div>

          {/* Reading Mode & Page Animation */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--muted)] mb-2">Layout</div>
              <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                {(['paginated', 'scrolled'] as const).map((flow) => {
                  const active = settings.flow === flow;
                  return (
                    <button
                      key={flow}
                      type="button"
                      onClick={() => onChange({ flow })}
                      className="min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap"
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

            {!isPdf && (
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Page turn</div>
                <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                  {(['slide', 'none'] as const).map((anim) => {
                    const active = settings.pageAnimation === anim;
                    return (
                      <button
                        key={anim}
                        type="button"
                        onClick={() => onChange({ pageAnimation: anim })}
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

          {/* Typography controls OR explanatory note for PDF / Fixed Layout */}
          {hideTypography ? (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-3.5 text-xs leading-relaxed text-[var(--muted)]">
              {isPdf
                ? 'Typography controls (font, size, spacing, and margins) are hidden for PDF files because PDFs use a fixed page layout. Pinch to zoom in, or switch between Pages and Scroll.'
                : 'Typography controls are hidden for this fixed-layout book or comic archive because its pages are pre-designed.'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Font family */}
              <div>
                <div className="text-xs font-medium text-[var(--muted)] mb-2">Font</div>
                <div className="flex flex-col gap-1.5">
                  {READING_FONT_ORDER.map((id) => {
                    const active = settings.fontFamily === id;
                    const entry = FONT_STACKS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChange({ fontFamily: id })}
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

              {/* Font size stepper */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[var(--muted)]">Size</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.fontSize} px</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })}
                    className="min-h-[46px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-sm font-semibold text-[var(--ink)]"
                    aria-label="Decrease font size"
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ fontSize: Math.min(32, settings.fontSize + 1) })}
                    className="min-h-[46px] rounded-xl border border-[var(--hairline)] bg-[var(--bg)] text-lg font-semibold text-[var(--ink)]"
                    aria-label="Increase font size"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Line spacing */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Line spacing</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={1.2}
                  max={2.2}
                  step={0.05}
                  value={settings.lineHeight}
                  onChange={(e) => onChange({ lineHeight: parseFloat(e.target.value) })}
                />
              </div>

              {/* Letter spacing */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Letter spacing</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.letterSpacing.toFixed(2)} em</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={-0.02}
                  max={0.14}
                  step={0.01}
                  value={settings.letterSpacing}
                  onChange={(e) => onChange({ letterSpacing: parseFloat(e.target.value) })}
                />
              </div>

              {/* Paragraph spacing */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Paragraph spacing</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.paragraphSpacing.toFixed(2)} em</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={0.2}
                  max={1.8}
                  step={0.1}
                  value={settings.paragraphSpacing}
                  onChange={(e) => onChange({ paragraphSpacing: parseFloat(e.target.value) })}
                />
              </div>

              {/* Margins */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--muted)]">Margins</span>
                  <span className="tabular-nums text-[var(--ink)]">{settings.marginX} px</span>
                </div>
                <input
                  type="range"
                  className="shelfie-range"
                  min={12}
                  max={48}
                  step={2}
                  value={settings.marginX}
                  onChange={(e) => onChange({ marginX: parseInt(e.target.value, 10) })}
                />
              </div>

              {/* Align & Hyphenation */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-medium text-[var(--muted)] mb-2">Alignment</div>
                  <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                    {([true, false] as const).map((isJustify) => {
                      const active = settings.justify === isJustify;
                      return (
                        <button
                          key={String(isJustify)}
                          type="button"
                          onClick={() => onChange({ justify: isJustify })}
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

                <div>
                  <div className="text-xs font-medium text-[var(--muted)] mb-2">Hyphenation</div>
                  <div className="grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg)] p-1">
                    {([true, false] as const).map((on) => {
                      const active = settings.hyphenate === on;
                      return (
                        <button
                          key={String(on)}
                          type="button"
                          onClick={() => onChange({ hyphenate: on })}
                          className="min-h-[40px] rounded-lg text-xs font-medium"
                          style={{
                            backgroundColor: active ? 'var(--surface)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--muted)',
                          }}
                        >
                          {on ? 'On' : 'Off'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Brightness overlay */}
          <div className="pt-2 border-t border-[var(--hairline)]">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-[var(--muted)]">Screen dim</span>
              <span className="tabular-nums text-[var(--ink)]">
                {Math.round(settings.brightness * 100)}%
              </span>
            </div>
            <input
              type="range"
              className="shelfie-range"
              min={0.3}
              max={1}
              step={0.05}
              value={settings.brightness}
              onChange={(e) => onChange({ brightness: parseFloat(e.target.value) })}
            />
          </div>

          {/* Keep screen on */}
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
      </div>
    </div>
  );
}
