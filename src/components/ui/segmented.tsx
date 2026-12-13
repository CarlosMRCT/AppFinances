import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  leading?: ReactNode;
};

type SegmentedProps<T extends string> = {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Nome do grupo para leitor de tela. */
  label: string;
  className?: string;
};

export function Segmented<T extends string>({ options, value, onChange, label, className }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex gap-1 rounded-field bg-sand p-1', className)}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-field border px-2 text-[14px] transition-colors duration-150',
              selected
                ? 'border-line bg-raised font-medium text-ink'
                : 'border-transparent text-ink-soft hover:text-ink',
            )}>
            {option.leading && <span className="shrink-0">{option.leading}</span>}
            {/* Uma linha só: texto longo vira reticências em vez de esticar a barra. */}
            <span className="truncate whitespace-nowrap">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
