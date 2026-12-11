import { formatMonth } from '@/lib/month';
import { usePeriod, type ViewMode } from '@/providers/period-provider';

/** Seletor de mês (‹ Dezembro 2026 ›) e de visão (Eu / parceiro / Casal). */
export function PeriodHeader({ partnerName = 'Parceiro(a)' }: { partnerName?: string }) {
  const { month, previousMonth, nextMonth, view, setView } = usePeriod();

  const options: { value: ViewMode; label: string }[] = [
    { value: 'me', label: 'Eu' },
    { value: 'partner', label: partnerName },
    { value: 'couple', label: 'Casal' },
  ];

  return (
    <div className="flex flex-col gap-2 border-b border-line px-4 pb-4 pt-2">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" onClick={previousMonth} className="p-2 text-primary">
          <Chevron direction="left" />
        </button>
        <p className="flex-1 text-center text-lg font-semibold" aria-live="polite">
          {formatMonth(month)}
        </p>
        <button type="button" aria-label="Próximo mês" onClick={nextMonth} className="p-2 text-primary">
          <Chevron direction="right" />
        </button>
      </div>

      <div role="group" aria-label="Visão" className="flex rounded-xl bg-line/60 p-1">
        {options.map((option) => {
          const selected = option.value === view;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => setView(option.value)}
              className={`flex-1 truncate rounded-lg py-2 text-sm ${
                selected ? 'bg-primary font-semibold text-on-primary' : 'text-ink'
              }`}>
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d={direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
