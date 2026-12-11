import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

type EmptyStateProps = {
  /** Uma frase útil: o que falta e o que fazer. Sem ilustração. */
  children: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('rounded-card bg-sand px-4 py-5', className)}>
      <p className="max-w-[46ch] text-[15px] leading-6 text-ink">{children}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
