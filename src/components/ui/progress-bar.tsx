import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/money';

type ProgressBarProps = {
  /** Já gasto, em centavos. */
  value: number;
  /** Gasto + previsto até o fim do mês, em centavos. Desenha o marcador "comprometido". */
  committed?: number;
  /** Orçamento, em centavos. 0 = sem orçamento. */
  max: number;
  label: string;
  className?: string;
};

function ratio(part: number, whole: number): number {
  return Math.min(Math.max(part / whole, 0), 1);
}

/**
 * Semáforo: até 80% verde, até 100% ocre, acima de 100% terracota.
 * Orçamento zero mostra "sem orçamento", nunca divide por zero.
 */
export function ProgressBar({ value, committed, max, label, className }: ProgressBarProps) {
  if (max <= 0) {
    return (
      <div className={className}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] leading-6 text-ink">{label}</span>
          <span className="text-[13px] leading-5 text-ink-soft">sem orçamento</span>
        </div>
      </div>
    );
  }

  const spent = value / max;
  const fill = spent > 1 ? 'bg-terracotta' : spent > 0.8 ? 'bg-ochre' : 'bg-forest';
  const percent = Math.round(spent * 100);
  const marker = committed !== undefined && committed > value ? committed : null;

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[15px] leading-6 text-ink">{label}</span>
        <span className="tabular shrink-0 text-[13px] leading-5 text-ink-soft">
          {formatBRL(value)} de {formatBRL(max)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={`${percent}% gasto${marker !== null ? `, ${formatBRL(marker)} comprometido` : ''}`}
        className="relative mt-2 h-2 bg-sand">
        <div
          className={cn('h-full transition-[width] duration-200 ease-out', fill)}
          style={{ width: `${ratio(value, max) * 100}%` }}
        />
        {marker !== null ? (
          <div
            className="absolute -top-1 h-4 w-0.5 bg-ink transition-[left] duration-200 ease-out"
            style={{ left: `calc(${ratio(marker, max) * 100}% - 1px)` }}
            title="Comprometido"
          />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[13px] leading-5 text-ink-soft">
        <span className={cn('tabular', spent > 1 && 'text-terracotta')}>{percent}% gasto</span>
        {marker !== null ? <span className="tabular">comprometido {formatBRL(marker)}</span> : null}
      </div>
    </div>
  );
}
