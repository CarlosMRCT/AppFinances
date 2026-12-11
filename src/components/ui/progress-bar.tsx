import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';
import type { BarTone } from '@/lib/semaphore';

type ProgressBarProps = {
  /** Texto à esquerda, acima da barra. */
  label?: ReactNode;
  /** Texto à direita, acima da barra (ex.: "R$ 120,00 de R$ 300,00"). */
  detail?: ReactNode;
  /** % já gasto, como veio do banco. null = sem base para dividir. */
  spentPct: number | null;
  /** % comprometido (gasto + previsto). Desenha a segunda camada, mais clara. */
  committedPct?: number | null;
  /** Cor da parte gasta. A camada de comprometido usa ocre (previsto). */
  tone: BarTone;
  /** Mostrado no lugar da barra quando spentPct é null. */
  emptyText?: string;
  /** Linha abaixo da barra (legenda). */
  footer?: ReactNode;
  /** Nome da barra para leitor de tela. */
  ariaLabel: string;
  className?: string;
};

const FILL: Record<BarTone, string> = {
  forest: 'bg-forest',
  ochre: 'bg-ochre',
  terracotta: 'bg-terracotta',
};

function width(pct: number): string {
  return `${Math.min(Math.max(pct, 0), 100)}%`;
}

/**
 * Barra em duas camadas: a parte gasta (cor do semáforo) e, atrás dela, o
 * comprometido (ocre claro). Sem base (orçamento ou entradas zerados) mostra
 * emptyText, nunca divide por zero.
 */
export function ProgressBar({
  label,
  detail,
  spentPct,
  committedPct,
  tone,
  emptyText = 'sem orçamento',
  footer,
  ariaLabel,
  className,
}: ProgressBarProps) {
  const head =
    label || detail || spentPct === null ? (
      <div className="flex items-baseline justify-between gap-3">
        {label ? <span className="min-w-0 truncate text-[15px] leading-6 text-ink">{label}</span> : <span />}
        <span className="tabular shrink-0 text-[13px] leading-5 text-ink-soft">
          {spentPct === null ? emptyText : detail}
        </span>
      </div>
    ) : null;

  if (spentPct === null) {
    return (
      <div className={className}>
        {head}
        {footer ? <div className="mt-1 text-[13px] leading-5 text-ink-soft">{footer}</div> : null}
      </div>
    );
  }

  const showCommitted = committedPct !== undefined && committedPct !== null && committedPct > spentPct;

  return (
    <div className={className}>
      {head}
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(spentPct, 100)}
        aria-valuetext={`${spentPct}% gasto${showCommitted ? `, ${committedPct}% comprometido` : ''}`}
        className={cn('relative h-2 overflow-hidden bg-sand', head && 'mt-2')}>
        {showCommitted ? (
          <div
            className="absolute inset-y-0 left-0 bg-ochre/35 transition-[width] duration-200 ease-out"
            style={{ width: width(committedPct) }}
          />
        ) : null}
        <div
          className={cn('absolute inset-y-0 left-0 transition-[width] duration-200 ease-out', FILL[tone])}
          style={{ width: width(spentPct) }}
        />
      </div>
      {footer ? <div className="mt-1 text-[13px] leading-5 text-ink-soft">{footer}</div> : null}
    </div>
  );
}
