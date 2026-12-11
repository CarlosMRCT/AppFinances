import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

type Tab = { to: string; label: string; end?: boolean; icon: ReactNode };

const iconProps = {
  viewBox: '0 0 24 24',
  className: 'size-6',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const TABS: Tab[] = [
  {
    to: '/',
    label: 'Resumo',
    end: true,
    icon: (
      <svg {...iconProps}>
        <path d="M12 3v9h9" />
        <circle cx="12" cy="12" r="9" />
      </svg>
    ),
  },
  {
    to: '/lancamentos',
    label: 'Lançamentos',
    icon: (
      <svg {...iconProps}>
        <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
      </svg>
    ),
  },
  {
    to: '/cartao',
    label: 'Cartão',
    icon: (
      <svg {...iconProps}>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
      </svg>
    ),
  },
  {
    to: '/mais',
    label: 'Mais',
    icon: (
      <svg {...iconProps}>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </svg>
    ),
  },
];

/** Barra de abas fixa no rodapé, presa à largura da coluna central. */
export function TabBar() {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur min-[481px]:border-x">
      <ul className="flex">
        {TABS.map((tab) => (
          <li key={tab.to} className="flex-1">
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-xs ${isActive ? 'font-semibold text-primary' : 'text-muted'}`
              }>
              {tab.icon}
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
