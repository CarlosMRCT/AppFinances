import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { LEDGER } from '@/lib/ledger';
import { supabase } from '@/lib/supabase';

/**
 * Dívidas e "Quando as parcelas acabam". Parcelas pagas, saldo e alívio por
 * mês vêm prontos de debts_overview (supabase/migrations/20261212140000_*.sql).
 */

export type Debt = {
  id: string;
  owner_id: string;
  name: string;
  total_cents: number;
  installment_cents: number;
  installments: number;
  first_month: string;
  last_month: string;
  paid_count: number;
  remaining_cents: number;
  status: 'active' | 'paid';
  /** YYYY-MM em que foi marcada como quitada. */
  paid_month: string | null;
};

export type ReliefItem = {
  source: 'debt' | 'card';
  id: string;
  label: string;
  installments: number;
  /** Quanto deixa de sair por mês (na visão; parte da pessoa no Casal). */
  amount_cents: number;
  /** Dono (nulo nos parcelamentos do Casal). */
  owner_id: string | null;
  /** Parcela de terceiro (ex.: Mãe): só etiqueta, não conta como alívio. */
  third_party_name: string | null;
  counts: boolean;
};

export type ReliefMonth = { month: string; relief_cents: number; items: ReliefItem[] };

export type DebtsOverview = { current_month: string; debts: Debt[]; timeline: ReliefMonth[] };

export function useDebtsOverview(personId: string | null, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'debts', personId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('debts_overview', { p_person: personId });
      if (error) throw error;
      return data as unknown as DebtsOverview;
    },
  });
}

export type DebtValues = {
  owner_id: string;
  name: string;
  total_cents: number;
  installment_cents: number;
  installments: number;
  first_month: string;
};

function useInvalidateDebts() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: [LEDGER, 'debts'] });
}

export function useSaveDebt() {
  const invalidate = useInvalidateDebts();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: DebtValues }) => {
      const { error } = id
        ? await supabase.from('debts').update(values).eq('id', id)
        : await supabase.from('debts').insert(values);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Quitada grava a data no banco (trigger); voltar para ativa limpa. */
export function useSetDebtStatus() {
  const invalidate = useInvalidateDebts();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Debt['status'] }) => {
      const { error } = await supabase.from('debts').update({ status }).eq('id', id);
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
