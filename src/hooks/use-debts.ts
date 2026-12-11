import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { monthDataKeys } from '@/hooks/use-month-data';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { TablesInsert } from '@/types/database';

/**
 * Dívidas e "Quando as parcelas acabam". Parcelas pagas, saldo e alívio por mês
 * vêm prontos de debts_overview: a tela não soma nada.
 */

export type DebtLine = {
  id: string;
  owner_id: string;
  name: string;
  total_cents: number;
  installment_cents: number;
  installments: number;
  first_month: MonthKey;
  last_month: MonthKey;
  /** Parcelas com mês até o atual. */
  paid_count: number;
  remaining_cents: number;
  status: 'active' | 'paid';
  /** Mês em que foi marcada como quitada (São Paulo). */
  paid_month: MonthKey | null;
};

export type ReliefItem = {
  source: 'debt' | 'card';
  id: string;
  label: string;
  installments: number;
  /** Valor por mês na visão (parte da pessoa nos parcelados do Casal). */
  amount_cents: number;
  third_party_name: string | null;
  /** false = parcela de terceiro (ex.: Mãe): aparece, mas não é alívio da casa. */
  counts: boolean;
};

export type ReliefMonth = {
  /** Mês da última parcela. A partir do mês seguinte, o valor deixa de sair. */
  month: MonthKey;
  relief_cents: number;
  items: ReliefItem[];
};

export type DebtsOverview = {
  current_month: MonthKey;
  debts: DebtLine[];
  timeline: ReliefMonth[];
};

/** Sob monthDataKeys.all: compra no cartão salva em qualquer tela também atualiza a linha do tempo. */
export const debtKeys = {
  all: [...monthDataKeys.all, 'debts'] as const,
  overview: (person: string | null) => [...monthDataKeys.all, 'debts', 'overview', person] as const,
};

export function useDebtsOverview(person: string | null) {
  return useQuery({
    queryKey: debtKeys.overview(person),
    queryFn: async (): Promise<DebtsOverview> => {
      const { data, error } = await supabase.rpc('debts_overview', { p_person: person });
      if (error) throw error;
      // jsonb montado em debts_overview com exatamente os campos de DebtsOverview.
      return data as unknown as DebtsOverview;
    },
  });
}

function useInvalidateDebts() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: debtKeys.all });
}

export type DebtInput = Pick<
  TablesInsert<'debts'>,
  'household_id' | 'owner_id' | 'name' | 'installment_cents' | 'installments' | 'first_month'
>;

/** Total = parcela x parcelas: calculado, nunca digitado. */
export function useSaveDebt() {
  const invalidate = useInvalidateDebts();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: DebtInput }) => {
      const row = { ...values, total_cents: values.installment_cents * values.installments };
      const { error } = id
        ? await supabase.from('debts').update(row).eq('id', id)
        : await supabase.from('debts').insert(row);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useSetDebtPaid() {
  const invalidate = useInvalidateDebts();
  return useMutation({
    mutationFn: async ({ id, paid }: { id: string; paid: boolean }) => {
      const { error } = await supabase
        .from('debts')
        .update(paid ? { status: 'paid', paid_at: new Date().toISOString() } : { status: 'active', paid_at: null })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteDebt() {
  const invalidate = useInvalidateDebts();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('debts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
