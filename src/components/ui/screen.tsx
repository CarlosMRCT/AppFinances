import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';
import { Text } from './text';

type ScreenProps = {
  /** Título da tela em Bricolage Grotesque. */
  title?: string;
  children: ReactNode;
  className?: string;
};

/** Coluna de conteúdo abaixo do header e acima da barra de abas. */
export function Screen({ title, children, className }: ScreenProps) {
  return (
    <main
      className={cn('mx-auto w-full max-w-[720px] px-4 pt-6', className)}
      style={{ paddingBottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 32px)' }}>
      {title ? <Text variant="title" className="mb-6">{title}</Text> : null}
      <div className="flex flex-col gap-8">{children}</div>
    </main>
  );
}

/** Bloco dentro da tela. Rótulo em caixa normal, como um título de seção do caderno. */
export function Section({
  label,
  children,
  aside,
  id,
}: {
  label: string;
  children: ReactNode;
  aside?: ReactNode;
  /** Âncora para links como /cartao#acerto. */
  id?: string;
}) {
  return (
    <section id={id} className="flex scroll-mt-44 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] leading-6 font-semibold text-ink">{label}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
