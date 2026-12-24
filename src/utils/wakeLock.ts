let wakeLock: WakeLockSentinel | null = null;
let wantWakeLock = false;

async function acquire() {
  if (!wantWakeLock) return;
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  if (document.visibilityState !== 'visible') return;
  try {
    if (wakeLock && !wakeLock.released) return;
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
  } catch {
    // User agent denied or low-battery restriction — silently ignore
    wakeLock = null;
  }
}

function handleVisibility() {
  if (document.visibilityState === 'visible' && wantWakeLock) {
    void acquire();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', handleVisibility);
}

export function setWakeLockEnabled(enabled: boolean): void {
  wantWakeLock = enabled;
  if (enabled) {
    void acquire();
  } else if (wakeLock) {
    const current = wakeLock;
    wakeLock = null;
    current.release().catch(() => {});
  }
}

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}
