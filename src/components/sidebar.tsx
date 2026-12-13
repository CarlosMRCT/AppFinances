import { GearSixIcon, PlusIcon } from '@phosphor-icons/react';
import { Link, NavLink, useLocation } from 'react-router';

import { Avatar, Button, Wordmark } from '@/components/ui';
import { cn } from '@/lib/cn';
import { TABS } from '@/lib/tabs';
import { useAccount } from '@/lib/use-account';
import { usePeriod } from '@/lib/use-period';
import { useLaunch } from '@/providers/launch-provider';

const ITEM =
  'flex h-10 items-center gap-3 rounded-field px-3 text-[15px] transition-colors duration-150 hover:bg-sand';

/**
 * Navegação do desktop (a partir de 1024 px): nome do app, Lançar, as abas e,
 * embaixo, quem está logado com o caminho para Ajustes. No celular quem faz
 * esse papel é o header com a barra de abas de baixo.
 */
export function Sidebar() {
  const { search, pathname } = useLocation();
  const period = usePeriod();
  const account = useAccount();
  const { openLaunch } = useLaunch();
  const inSettings = pathname.startsWith('/ajustes');

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
      <Wordmark className="px-3" />
      <Button className="mt-6" block icon={<PlusIcon size={18} aria-hidden />} onClick={() => openLaunch(period.personId)}>
        Lançar
      </Button>

      <nav aria-label="Abas" className="mt-6">
        <ul className="flex flex-col gap-1">
          {TABS.map(({ to, label, icon: TabIcon }) => (
            <li key={to}>
              <NavLink
                to={{ pathname: to, search }}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(ITEM, isActive ? 'bg-sand font-medium text-ink' : 'text-ink-soft hover:text-ink')
                }>
                {({ isActive }) => (
                  <>
                    <TabIcon size={20} aria-hidden className={isActive ? 'text-blue' : undefined} />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Link
        to={`/ajustes${search}`}
        aria-current={inSettings ? 'page' : undefined}
        className={cn(ITEM, 'mt-auto h-12', inSettings ? 'bg-sand text-ink' : 'text-ink')}>
        <Avatar person={account} size="md" decorative />
        <span className="min-w-0 flex-1 truncate">{account.name}</span>
        <GearSixIcon size={20} aria-hidden className="text-ink-soft" />
        <span className="sr-only">Ajustes</span>
      </Link>
    </aside>
  );
}
