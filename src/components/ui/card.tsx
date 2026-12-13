import type { ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/cn';

type CardProps = {
  /** surface: superfície com borda. sand: faixa (areia), sem borda (para destacar sem sombra). */
  tone?: 'surface' | 'sand';
  /** Sem padding interno, para listas de Row que vão até a borda. */
  flush?: boolean;
} & ComponentPropsWithoutRef<'div'>;

export function Card({ tone = 'surface', flush = false, className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card',
        tone === 'surface' ? 'border border-line bg-surface' : 'bg-sand',
        !flush && 'p-4',
        className,
      )}
      {...rest}
    />
  );
}
