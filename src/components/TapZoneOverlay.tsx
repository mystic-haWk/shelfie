import { TAP_ZONE_SHORT_LABELS, type TapZoneAction, type TapZoneConfig } from '../types';

export function resolveEffectiveZones(
  config: TapZoneConfig,
  isRtl = false
): {
  leftWidth: number;
  centerWidth: number;
  rightWidth: number;
  leftAction: TapZoneAction;
  centerAction: TapZoneAction;
  rightAction: TapZoneAction;
} {
  const mirror = Boolean(config.invertZones) !== Boolean(isRtl);
  const leftWidth = mirror ? config.rightWidth : config.leftWidth;
  const rightWidth = mirror ? config.leftWidth : config.rightWidth;
  const centerWidth = Math.max(0, 100 - leftWidth - rightWidth);
  const leftAction = mirror ? config.rightAction : config.leftAction;
  const rightAction = mirror ? config.leftAction : config.rightAction;

  return {
    leftWidth,
    centerWidth,
    rightWidth,
    leftAction,
    centerAction: config.centerAction,
    rightAction,
  };
}

interface TapZoneOverlayProps {
  config: TapZoneConfig;
  isRtl?: boolean;
  /** 'hint' renders full-screen translucent reader overlay; 'preview' renders phone diagram inside Settings. */
  variant: 'hint' | 'preview';
  onDismiss?: () => void;
}

const ZONE_TINTS: Record<'left' | 'center' | 'right', { bg: string; border: string }> = {
  left: {
    bg: 'rgba(66, 122, 161, 0.24)',
    border: 'rgba(66, 122, 161, 0.6)',
  },
  center: {
    bg: 'rgba(130, 130, 130, 0.2)',
    border: 'rgba(130, 130, 130, 0.55)',
  },
  right: {
    bg: 'rgba(82, 148, 109, 0.24)',
    border: 'rgba(82, 148, 109, 0.6)',
  },
};

export function TapZoneOverlay({
  config,
  isRtl = false,
  variant,
  onDismiss,
}: TapZoneOverlayProps) {
  const zones = resolveEffectiveZones(config, isRtl);

  const items: Array<{
    key: 'left' | 'center' | 'right';
    width: number;
    action: TapZoneAction;
  }> = [
    { key: 'left', width: zones.leftWidth, action: zones.leftAction },
    { key: 'center', width: zones.centerWidth, action: zones.centerAction },
    { key: 'right', width: zones.rightWidth, action: zones.rightAction },
  ];

  const isHint = variant === 'hint';

  return (
    <div
      className={
        isHint
          ? 'fixed inset-0 z-50 flex anim-fade ui-no-select'
          : 'relative w-full h-full flex overflow-hidden rounded-[14px] ui-no-select'
      }
      style={
        isHint
          ? {
              paddingTop: 'var(--safe-top)',
              paddingBottom: 'var(--safe-bottom)',
              paddingLeft: 'var(--safe-left)',
              paddingRight: 'var(--safe-right)',
            }
          : undefined
      }
      onClick={isHint ? onDismiss : undefined}
      role={isHint ? 'button' : undefined}
      tabIndex={isHint ? 0 : undefined}
      aria-label={isHint ? 'Tap zones guide. Tap to dismiss.' : undefined}
    >
      {items.map((item, idx) => {
        if (item.width <= 0) return null;
        const tint = ZONE_TINTS[item.key];
        return (
          <div
            key={item.key}
            className="flex flex-col items-center justify-center text-center px-1"
            style={{
              width: `${item.width}%`,
              backgroundColor: tint.bg,
              borderLeft: idx > 0 ? `1px dashed ${tint.border}` : undefined,
              color: isHint ? '#FFFFFF' : 'var(--ink)',
            }}
          >
            <span
              className={
                isHint
                  ? 'px-2.5 py-1 rounded-lg bg-black/65 text-[14px] font-semibold'
                  : 'text-[12px] font-semibold leading-tight'
              }
            >
              {TAP_ZONE_SHORT_LABELS[item.action]}
            </span>
            <span
              className={
                isHint
                  ? 'mt-1 px-1.5 py-0.5 rounded bg-black/50 text-[12px] tabular-nums'
                  : 'mt-0.5 text-[11px] text-[var(--muted)] tabular-nums'
              }
            >
              {item.width}%
            </span>
          </div>
        );
      })}

      {isHint && (
        <div
          className="fixed left-0 right-0 flex justify-center pointer-events-none"
          style={{ bottom: 'calc(var(--safe-bottom) + 28px)' }}
        >
          <span className="rounded-lg bg-black/75 px-3.5 py-1.5 text-[12px] font-medium text-white">
            Tap anywhere to dismiss
          </span>
        </div>
      )}
    </div>
  );
}
