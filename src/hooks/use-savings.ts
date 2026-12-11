import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { monthDataKeys } from '@/hooks/use-month-data';
import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Database, TablesInsert, TablesUpdate } from '@/types/database';

/**
 * Caixinha. Saldo, progresso da meta e histórico vêm das RPCs da migration
 * 20261213120000_savings_and_reconciliation.sql: o app não soma nada.
 * Guardar = savings_in (sai do dinheiro do mês). Resgatar = savings_out (entrada "Resgate").
 */

export type SavingsBox = {
  id: string;
  owner_id: string;
  name: string;
  institution: string | null;
  goal_cents: number | null;
  saved_cents: number;
  withdrawn_cents: number;
  balance_cents: number;
  /** Pontos-base (10000 = 100%). Nulo sem meta. */
  goal_bp: number | null;
};

/** Formato do jsonb de savings_overview. */
export type SavingsOverview = {
  total_cents: number;
  /** Guardados lançados sem caixinha (antes de existir uma). */
  unassigned_cents: number;
  boxes: SavingsBox[];
};

export type SavingsHistoryLine = Database['public']['Functions']['savings_box_history']['Returns'][number];

/** Sob monthDataKeys.all: qualquer lançamento salvo atualiza a caixinha também. */
export const savingsKeys = {
  overview: [...monthDataKeys.all, 'savings'] as const,
  history: (boxId: string) => [...monthDataKeys.all, 'savings-history', boxId] as const,
};

export function useSavingsOverview() {
  return useQuery({
    queryKey: savingsKeys.overview,
    queryFn: async (): Promise<SavingsOverview> => {
      const { data, error } = await supabase.rpc('savings_overview');
      if (error) throw error;
      // jsonb montado em savings_overview com exatamente os campos de SavingsOverview.
      return data as unknown as SavingsOverview;
    },
  });
}

export function useSavingsHistory(boxId: string | null) {
  return useQuery({
    queryKey: savingsKeys.history(boxId ?? ''),
    enabled: !!boxId,
    queryFn: async (): Promise<SavingsHistoryLine[]> => {
      const { data, error } = await supabase.rpc('savings_box_history', { p_box_id: boxId! });
      if (error) throw error;
      return data;
    },
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: monthDataKeys.all });
}

export function useSaveSavingsBox() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (
      input:
        | { mode: 'update'; id: string; values: TablesUpdate<'savings_boxes'> }
        | { mode: 'create'; values: TablesInsert<'savings_boxes'> },
    ) => {
      if (input.mode === 'update') {
        const { error } = await supabase.from('savings_boxes').update(input.values).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('savings_boxes').insert(input.values);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
  });
}

export function useDeleteSavingsBox() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (boxId: string) => {
      const { error } = await supabase.rpc('delete_savings_box', { p_box_id: boxId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export type SavingsMove = {
  direction: 'in' | 'out';
  boxId: string;
  amountCents: number;
  /** YYYY-MM-DD */
  date: string;
  /** Mês em que conta. Nulo = mês da data. */
  competenceMonth: MonthKey | null;
};

export function useSavingsMove() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (move: SavingsMove) => {
      const args = {
        p_box_id: move.boxId,
        p_amount_cents: move.amountCents,
        p_date: move.date,
        p_competence_month: move.competenceMonth,
      };
      const { error } =
        move.direction === 'in'
          ? await supabase.rpc('savings_deposit', args)
          : await supabase.rpc('savings_withdraw', args);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Mensagem para os erros conhecidos das RPCs da caixinha. */
export function savingsErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : '';
  if (message.includes('insufficient_balance')) return 'O resgate é maior que o saldo da caixinha.';
  if (message.includes('box_has_balance')) return 'Resgate o saldo antes de excluir a caixinha.';
  if (message.includes('invalid_savings_box')) return 'Caixinha não encontrada. Ela pode ter sido excluída.';
  return 'Não foi possível salvar. Confira a conexão e tente de novo.';
}
