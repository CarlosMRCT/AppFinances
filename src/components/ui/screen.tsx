import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';
import { Text } from './text';

type ScreenProps = {
  /** Título da tela em Fraunces. */
  title?: string;
  children: ReactNode;
  className?: string;
};

/** Coluna de conteúdo abaixo do header e acima da barra de abas. */
export function Screen({ title, children, className }: ScreenProps) {
  return (
    <main
      className={cn('mx-auto w-full max-w-[720px] px-4 pt-6', className)}
      style={{ paddingBottom: 'calc(64px + env(safe-area-inset-bottom) + 32px)' }}>
      {title ? <Text variant="title" className="mb-6">{title}</Text> : null}
      <div className="flex flex-col gap-8">{children}</div>
    </main>
  );
}

/** Bloco dentro da tela, com rótulo pequeno. */
export function Section({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] leading-5 font-semibold tracking-[0.04em] text-ink-soft uppercase">{label}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
