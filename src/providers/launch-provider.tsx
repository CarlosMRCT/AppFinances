import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import { Sheet, Text } from '@/components/ui';

type LaunchContextValue = { openLaunch: () => void };

const LaunchContext = createContext<LaunchContextValue | null>(null);

/** Gaveta "Lançar", aberta pelo header e pelos estados vazios. */
export function LaunchProvider({ children }: PropsWithChildren) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ openLaunch: () => setOpen(true) }), []);

  return (
    <LaunchContext.Provider value={value}>
      {children}
      <Sheet open={open} onOpenChange={setOpen} title="Lançar">
        <Text tone="soft">
          O formulário de lançamento entra junto com as tabelas do banco, na próxima etapa.
        </Text>
      </Sheet>
    </LaunchContext.Provider>
  );
}

export function useLaunch(): LaunchContextValue {
  const ctx = useContext(LaunchContext);
  if (!ctx) throw new Error('useLaunch precisa estar dentro de <LaunchProvider>');
  return ctx;
}
