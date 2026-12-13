import { CaretLeftIcon, CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';

import type { Person } from '@/lib/household';
import { Avatar } from './avatar';
import { Button } from './button';
import { Segmented } from './segmented';

type HeaderProps = {
  monthLabel: string;
  monthClosed: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onLaunch: () => void;
  /** Pessoa logada: o avatar leva para Ajustes. */
  account: Pick<Person, 'name' | 'tone' | 'initials'>;
  accountHref: string;
  people: Person[];
  view: string;
  onViewChange: (slug: string) => void;
};

/** Header fixo das abas: marca, mês, Lançar, avatar e a visão (pessoa ou casal). */
export function Header({
  monthLabel,
  monthClosed,
  onPreviousMonth,
  onNextMonth,
  onLaunch,
  account,
  accountHref,
  people,
  view,
  onViewChange,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper pt-safe">
      <div className="mx-auto w-full max-w-[720px] px-4 pt-3 pb-3">
        <div className="flex items-center gap-3">
          <p className="font-display text-[24px] leading-8 font-[520] tracking-[-0.01em] text-ink">nosso bolso</p>
          <div className="ml-auto flex items-center gap-3">
            <Button size="sm" icon={<PlusIcon size={18} aria-hidden />} onClick={onLaunch}>
              Lançar
            </Button>
            <Link
              to={accountHref}
              className="inline-flex size-9 items-center justify-center rounded-full"
              aria-label={`Ajustes (${account.name})`}>
              <Avatar person={account} size="md" decorative />
            </Link>
          </div>
        </div>

        <div className="mt-1 -ml-2 flex items-center">
          <button
            type="button"
            onClick={onPreviousMonth}
            className="inline-flex size-8 items-center justify-center rounded-field text-ink-soft hover:bg-sand hover:text-ink"
            aria-label="Mês anterior">
            <CaretLeftIcon size={16} aria-hidden />
          </button>
          <p className="px-1 text-[14px] leading-5" aria-live="polite">
            <span className="font-medium text-ink">{monthLabel}</span>
            <span className="text-ink-soft"> · {monthClosed ? 'fechado' : 'em aberto'}</span>
          </p>
          <button
            type="button"
            onClick={onNextMonth}
            className="inline-flex size-8 items-center justify-center rounded-field text-ink-soft hover:bg-sand hover:text-ink"
            aria-label="Próximo mês">
            <CaretRightIcon size={16} aria-hidden />
          </button>
        </div>

        <Segmented
          className="mt-3"
          label="Ver as contas de"
          value={view}
          onChange={onViewChange}
          options={people.map((person) => ({
            value: person.slug,
            label: person.name,
            leading: <Avatar person={person} size="xs" decorative />,
          }))}
        />
      </div>
    </header>
  );
}
