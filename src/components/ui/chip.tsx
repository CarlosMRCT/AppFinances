import type { ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/cn';

type ChipProps = { selected?: boolean } & ComponentPropsWithoutRef<'button'>;

/** Filtro. É o único elemento arredondado em pílula do app. */
export function Chip({ selected = false, className, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[14px] transition-colors duration-150',
        selected ? 'border-ink bg-ink text-paper' : 'border-line bg-surface text-ink hover:bg-sand',
        className,
      )}
      {...rest}
    />
  );
}
