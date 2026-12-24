import { memo } from 'react';
import { BookOpen, Search, Settings } from 'lucide-react';
import { useUiStore } from '../store/useUiStore';
import type { AppNavTab } from '../types';

const NAV_ITEMS: Array<{ id: AppNavTab; label: string; Icon: typeof BookOpen }> = [
  { id: 'library', label: 'Library', Icon: BookOpen },
  { id: 'search', label: 'Search', Icon: Search },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export const BottomNav = memo(function BottomNav() {
  const activeNav = useUiStore((s) => s.activeNav);
  const setActiveNav = useUiStore((s) => s.setActiveNav);

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--hairline)] bg-[var(--surface)] ui-no-select"
      style={{
        paddingBottom: 'var(--safe-bottom)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      <div className="mx-auto grid max-w-2xl grid-cols-3">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveNav(id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--accent)]"
              style={{ color: isActive ? 'var(--accent)' : 'var(--muted)' }}
            >
              <Icon size={21} strokeWidth={isActive ? 2.2 : 1.75} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
