import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { monthDataKeys } from '@/hooks/use-month-data';
import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Enums } from '@/types/database';

/**
 * Conferência com o banco. Privada: o banco devolve sempre a de quem está logado.
 * Saldo calculado, diferença e projeção vêm prontos da RPC reconciliation.
 */

export type ReconciliationLine = {
  id: string;
  date: string;
  description: string;
  kind: Enums<'transaction_kind'>;
  payment_method: Enums<'payment_method'>;
  /** Efeito na conta: entra = positivo. */
  signed_cents: number;
  reconciled: boolean;
};

export type OtherCompetenceLine = {
  id: string;
  date: string;
  competence_month: string;
  description: string;
  status: Enums<'transaction_status'>;
  signed_cents: number;
  /** true: conta neste mês, com data em outro. false: data neste mês, conta em outro. */
  counts_here: boolean;
};

/** Formato do jsonb de reconciliation. */
export type Reconciliation = {
  month: string;
  opening_informed: boolean;
  opening_cents: number | null;
  /** Saldo calculado no fim do mês anterior. Nulo se lá o inicial não foi informado. */
  suggested_opening_cents: number | null;
  income_cents: number;
  outflow_cents: number;
  calculated_cents: number;
  bank_balance_cents: number | null;
  bank_balance_at: string | null;
  /** banco - calculado. Nulo sem saldo do banco. */
  difference_cents: number | null;
  checked: boolean;
  planned_in_cents: number;
  planned_out_cents: number;
  projection_cents: number;
  /** Realizados do mês na conta, conferidos ou não. */
  lines: ReconciliationLine[];
  other_competence: OtherCompetenceLine[];
};

export const reconciliationKey = (month: MonthKey) => [...monthDataKeys.all, 'reconciliation', month] as const;

export function useReconciliation(month: MonthKey, enabled = true) {
  return useQuery({
    queryKey: reconciliationKey(month),
    enabled,
    queryFn: async (): Promise<Reconciliation> => {
      const { data, error } = await supabase.rpc('reconciliation', { p_month: month });
      if (error) throw error;
      // jsonb montado em reconciliation com exatamente os campos de Reconciliation.
      return data as unknown as Reconciliation;
    },
  });
}

export function useSaveReconciliation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      month: MonthKey;
      openingCents: number;
      bankBalanceCents: number | null;
      bankBalanceAt: string | null;
    }) => {
      const { error } = await supabase.rpc('save_reconciliation', {
        p_month: input.month,
        p_opening_cents: input.openingCents,
        p_bank_balance_cents: input.bankBalanceCents,
        p_bank_balance_at: input.bankBalanceAt,
      });
      if (error) throw error;
    },
    // O selo "Conferido" do Início vem do home_summary: invalida tudo do mês.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: monthDataKeys.all }),
  });
}

/** Marca um lançamento como conferido no extrato. Atualiza a lista na hora e confirma no banco. */
export function useSetReconciled(month: MonthKey) {
  const queryClient = useQueryClient();
  const key = reconciliationKey(month);
  return useMutation({
    mutationFn: async ({ id, reconciled }: { id: string; reconciled: boolean }) => {
      const { error } = await supabase.rpc('set_transaction_reconciled', {
        p_transaction_id: id,
        p_reconciled: reconciled,
      });
      if (error) throw error;
    },
    onMutate: async ({ id, reconciled }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Reconciliation>(key);
      if (previous) {
        queryClient.setQueryData<Reconciliation>(key, {
          ...previous,
          lines: previous.lines.map((l) => (l.id === id ? { ...l, reconciled } : l)),
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
