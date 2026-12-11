import { CouchIcon, CreditCardIcon, FileArrowUpIcon, HouseIcon, type Icon } from '@phosphor-icons/react';
import { NavLink, useLocation } from 'react-router';

import { cn } from '@/lib/cn';

const TABS: { to: string; label: string; icon: Icon }[] = [
  { to: '/', label: 'Início', icon: HouseIcon },
  { to: '/cartao', label: 'Cartão', icon: CreditCardIcon },
  { to: '/importar', label: 'Importar', icon: FileArrowUpIcon },
  { to: '/morar-juntos', label: 'Morar juntos', icon: CouchIcon },
];

/** Barra de abas fixa embaixo. Mantém ?mes e ?visao ao trocar de aba. */
export function BottomNav() {
  const { search } = useLocation();
  return (
    <nav aria-label="Abas" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-safe">
      <ul className="mx-auto grid h-16 w-full max-w-[720px] grid-cols-4">
        {TABS.map(({ to, label, icon: TabIcon }) => (
          <li key={to}>
            <NavLink
              to={{ pathname: to, search }}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex h-full flex-col items-center justify-center gap-1 text-[12px] leading-4 transition-colors duration-150',
                  isActive ? 'font-medium text-forest' : 'text-ink-soft hover:text-ink',
                )
              }>
              {({ isActive }) => (
                <>
                  {isActive ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 bg-forest" /> : null}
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
