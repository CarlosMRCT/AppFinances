import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import { addMonths, currentMonth, type MonthKey } from '@/lib/month';

/**
 * Visão dos dados:
 * - "me": meus lançamentos pessoais + minha parte dos lançamentos da casa
 * - "partner": idem para o parceiro
 * - "couple": tudo da casa
 */
export type ViewMode = 'me' | 'partner' | 'couple';

type PeriodState = {
  month: MonthKey;
  setMonth: (month: MonthKey) => void;
  nextMonth: () => void;
  previousMonth: () => void;
  view: ViewMode;
  setView: (view: ViewMode) => void;
};

const PeriodContext = createContext<PeriodState | null>(null);

export function PeriodProvider({ children }: PropsWithChildren) {
  const [month, setMonth] = useState<MonthKey>(() => currentMonth());
  const [view, setView] = useState<ViewMode>('me');

  const value = useMemo<PeriodState>(
    () => ({
      month,
      setMonth,
      nextMonth: () => setMonth((m) => addMonths(m, 1)),
      previousMonth: () => setMonth((m) => addMonths(m, -1)),
      view,
      setView,
    }),
    [month, view],
  );

  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePeriod(): PeriodState {
  const ctx = useContext(PeriodContext);
  if (!ctx) throw new Error('usePeriod precisa estar dentro de <PeriodProvider>');
  return ctx;
}
