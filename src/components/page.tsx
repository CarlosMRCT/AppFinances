import type { PropsWithChildren } from 'react';
import { Link } from 'react-router';

/** Cabeçalho de página com título e, opcionalmente, link de voltar. */
export function Page({ title, backTo, children }: PropsWithChildren<{ title: string; backTo?: string }>) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-bg/95 px-4 pb-2 pt-[max(env(safe-area-inset-top),1rem)] backdrop-blur">
        {backTo ? (
          <Link to={backTo} aria-label="Voltar" className="-ml-2 p-2 text-primary">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        ) : null}
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>
      {children}
    </div>
  );
}
