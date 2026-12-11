import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { LEDGER, useInvalidateLedger } from '@/lib/ledger';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

/**
 * Caixinha. Saldo, total e progresso da meta vêm das RPCs de
 * supabase/migrations/20261212130000_savings_and_reconciliation.sql; aqui não
 * se soma nada. Guardar = savings_in (sai do dinheiro do mês); resgatar =
 * savings_out (entrada "Resgate").
 */

type Fn = Database['public']['Functions'];

export type SavingsBoxLine = Fn['savings_boxes_overview']['Returns'][number];
export type SavingsMove = Fn['savings_box_history']['Returns'][number];

export type SavingsBoxValues = {
  name: string;
  institution: string | null;
  goal_cents: number | null;
  owner_id: string;
};

export function useSavingsOverview(enabled = true) {
  return useQuery({
    // Debaixo de LEDGER: um lançamento de caixinha pelo Lançar também atualiza o saldo.
    queryKey: [LEDGER, 'savings-overview'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('savings_boxes_overview');
      if (error) throw error;
      return data;
    },
  });
}

/** boxId nulo = movimentos sem caixinha. */
export function useSavingsHistory(boxId: string | null, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'savings-history', boxId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('savings_box_history', { p_box: boxId });
      if (error) throw error;
      return data;
    },
  });
}

function useInvalidateSavings() {
  const client = useQueryClient();
  const invalidateLedger = useInvalidateLedger();
  return () => Promise.all([client.invalidateQueries({ queryKey: ['savings-boxes'] }), invalidateLedger()]);
}

export function useSaveSavingsBox() {
  const invalidate = useInvalidateSavings();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: SavingsBoxValues }) => {
      const { error } = id
        ? await supabase.from('savings_boxes').update(values).eq('id', id)
        : await supabase.from('savings_boxes').insert(values);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteSavingsBox() {
  const invalidate = useInvalidateSavings();
  return useMutation({
    mutationFn: async (boxId: string) => {
      const { error } = await supabase.rpc('delete_savings_box', { p_box: boxId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export type SavingsMoveInput = {
  boxId: string;
  amountCents: number;
  date: string;
  /** Mês em que o movimento conta. Nulo = mês da data. */
  competenceMonth?: MonthKey | null;
};

/** Guardar (in) ou resgatar (out). */
export function useSavingsMove(direction: 'in' | 'out') {
  const invalidate = useInvalidateSavings();
  return useMutation({
    mutationFn: async ({ boxId, amountCents, date, competenceMonth = null }: SavingsMoveInput) => {
      const args = {
        p_box: boxId,
        p_amount_cents: amountCents,
        p_date: date,
        p_competence_month: competenceMonth,
      };
      const { error } =
        direction === 'in'
          ? await supabase.rpc('savings_deposit', args)
          : await supabase.rpc('savings_withdraw', args);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Mensagem em português para os erros das RPCs da caixinha. */
export function savingsErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? '');
  if (message.includes('INSUFFICIENT_BALANCE')) return 'O resgate é maior que o saldo da caixinha.';
  if (message.includes('BOX_HAS_BALANCE')) return 'A caixinha ainda tem saldo. Resgate tudo antes de excluir.';
  if (message.includes('SAVINGS_BOX_NOT_FOUND')) return 'Essa caixinha não existe mais.';
  if (message.includes('INVALID_AMOUNT')) return 'Informe um valor maior que zero.';
  return fallback;
}
