import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/cn';

type RowProps = {
  title: ReactNode;
  /** Linha de baixo: data, categoria, forma de pagamento. */
  subtitle?: ReactNode;
  /** À esquerda: avatar da pessoa, ícone de categoria. */
  leading?: ReactNode;
  /** À direita: normalmente um <Money>. */
  trailing?: ReactNode;
  /** Abaixo do valor: "previsto", "2/10". */
  trailingCaption?: ReactNode;
  to?: string;
  onClick?: () => void;
  className?: string;
};

/**
 * Linha de extrato. Use dentro de <RowList>, que desenha os divisores.
 */
export function Row({ title, subtitle, leading, trailing, trailingCaption, to, onClick, className }: RowProps) {
  const interactive = Boolean(to || onClick);
  const classes = cn(
    'flex w-full min-h-14 items-center gap-3 px-4 py-3 text-left',
    interactive && 'transition-colors duration-150 hover:bg-sand active:bg-sand',
    className,
  );
  const content = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-6 text-ink">{title}</span>
        {subtitle ? <span className="block truncate text-[13px] leading-5 text-ink-soft">{subtitle}</span> : null}
      </span>
      {trailing || trailingCaption ? (
        <span className="flex shrink-0 flex-col items-end">
          {trailing}
          {trailingCaption ? <span className="text-[13px] leading-5 text-ink-soft">{trailingCaption}</span> : null}
        </span>
      ) : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {content}
      </button>
    );
  }
  return <div className={classes}>{content}</div>;
}

/** Lista no estilo extrato: linhas separadas por divisor de 1px, dentro de um card. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-card border border-line bg-surface', className)}>
      <div className="divide-y divide-line">{children}</div>
    </div>
  );
}
