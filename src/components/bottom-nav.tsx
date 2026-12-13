import { NavLink, useLocation } from 'react-router';

import { cn } from '@/lib/cn';
import { TABS } from '@/lib/tabs';

/** Barra de abas fixa embaixo, só no celular e tablet (no desktop vira a barra lateral). Mantém ?mes e ?visao. */
export function BottomNav() {
  const { search } = useLocation();
  return (
    <nav aria-label="Abas" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-safe lg:hidden">
      <ul className="mx-auto grid h-16 w-full max-w-[720px] grid-cols-4">
        {TABS.map(({ to, label, icon: TabIcon }) => (
          <li key={to}>
            <NavLink
              to={{ pathname: to, search }}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex h-full flex-col items-center justify-center gap-1 text-[12px] leading-4 transition-colors duration-150',
                  isActive ? 'font-medium text-blue' : 'text-ink-soft hover:text-ink',
                )
              }>
              {({ isActive }) => (
                <>
                  {isActive ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 bg-blue" /> : null}
                  <TabIcon size={22} aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
