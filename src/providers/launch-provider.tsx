import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import { LaunchForm, type LaunchRequest } from '@/components/launch-form';
import { Sheet, useToast } from '@/components/ui';
import type { Attachment } from '@/lib/attachments';
import type { MonthEntry } from '@/lib/ledger';

type LaunchContextValue = {
  /** Novo lançamento. personId: visão aberta, vira o "de quem" padrão. */
  openLaunch: (personId?: string | null) => void;
  /** Documento de "A classificar" vira lançamento (fica anexado). */
  openFromDocument: (attachment: Attachment, personId?: string | null) => void;
  openEdit: (entry: MonthEntry) => void;
  openDuplicate: (entry: MonthEntry) => void;
};

const LaunchContext = createContext<LaunchContextValue | null>(null);

const TITLES: Record<LaunchRequest['mode'], string> = {
  new: 'Lançar',
  edit: 'Editar lançamento',
  duplicate: 'Duplicar lançamento',
};

/** Gaveta "Lançar", aberta pelo header, pelos estados vazios e pelas linhas do extrato. */
export function LaunchProvider({ children }: PropsWithChildren) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<LaunchRequest>({ mode: 'new', personId: null });
  // Cada abertura monta um formulário novo, com os valores daquela abertura.
  const [formKey, setFormKey] = useState(0);

  const value = useMemo<LaunchContextValue>(() => {
    const show = (next: LaunchRequest) => {
      setRequest(next);
      setFormKey((k) => k + 1);
      setOpen(true);
    };
    return {
      openLaunch: (personId = null) => show({ mode: 'new', personId }),
      openFromDocument: (attachment, personId = null) => show({ mode: 'new', personId, attachment }),
      openEdit: (entry) => show({ mode: 'edit', entry }),
      openDuplicate: (entry) => show({ mode: 'duplicate', entry }),
    };
  }, []);

  return (
    <LaunchContext.Provider value={value}>
      {children}
      <Sheet open={open} onOpenChange={setOpen} title={TITLES[request.mode]}>
        <LaunchForm
          key={formKey}
          request={request}
          onDone={(message) => {
            setOpen(false);
            toast(message);
          }}
        />
      </Sheet>
    </LaunchContext.Provider>
  );
}

export function useLaunch(): LaunchContextValue {
  const ctx = useContext(LaunchContext);
  if (!ctx) throw new Error('useLaunch precisa estar dentro de <LaunchProvider>');
  return ctx;
}
