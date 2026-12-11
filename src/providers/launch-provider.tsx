import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import { TransactionSheet, type LaunchPayload } from '@/components/transaction-sheet';

type LaunchApi = {
  /** Abre o sheet de lançamento: em branco, editando ou duplicando um lançamento. */
  openLaunch: (payload?: LaunchPayload) => void;
};

const LaunchContext = createContext<LaunchApi | null>(null);

/** Um único sheet de lançamento para as abas: o botão Lançar do header e as ações da lista usam o mesmo. */
export function LaunchProvider({ children }: PropsWithChildren) {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<LaunchPayload>({ mode: 'new' });
  const [formKey, setFormKey] = useState(0);

  const openLaunch = useCallback((next: LaunchPayload = { mode: 'new' }) => {
    setPayload(next);
    setFormKey((k) => k + 1);
    setOpen(true);
  }, []);

  const close = useCallback(() => setOpen(false), []);
  const api = useMemo(() => ({ openLaunch }), [openLaunch]);

  return (
    <LaunchContext.Provider value={api}>
      {children}
      <TransactionSheet open={open} payload={payload} formKey={formKey} onClose={close} />
    </LaunchContext.Provider>
  );
}

export function useLaunch(): LaunchApi {
  const ctx = useContext(LaunchContext);
  if (!ctx) throw new Error('useLaunch precisa estar dentro de <LaunchProvider>');
  return ctx;
}
