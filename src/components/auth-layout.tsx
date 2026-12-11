import type { PropsWithChildren } from 'react';

export function AuthLayout({ title, subtitle, children }: PropsWithChildren<{ title: string; subtitle?: string }>) {
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-4 px-6 py-10">
      <header className="flex flex-col gap-1">
        <p className="text-sm font-medium tracking-wide text-primary">nosso bolso</p>
        <h1 className="text-3xl font-bold">{title}</h1>
        {subtitle ? <p className="text-muted">{subtitle}</p> : null}
      </header>
      {children}
    </main>
  );
}
