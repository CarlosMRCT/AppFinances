import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { monthDataKeys } from '@/hooks/use-month-data';
import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Tables, TablesInsert } from '@/types/database';

/**
 * Fixos (recurring_items). A geração dos previstos do mês é do banco
 * (generate_recurring_for_month), idempotente: chamar de novo nunca duplica.
 */

export type RecurringItem = Tables<'recurring_items'>;

const recurringKey = ['recurring-items'] as const;

export function useRecurringItems() {
  return useQuery({
    queryKey: recurringKey,
    queryFn: async (): Promise<RecurringItem[]> => {
      const { data, error } = await supabase
        .from('recurring_items')
        .select('*')
        .order('is_active', { ascending: false })
        .order('day_of_month')
        .order('description');
      if (error) throw error;
      return data;
    },
  });
}

async function generateForMonth(month: MonthKey): Promise<number> {
  const { data, error } = await supabase.rpc('generate_recurring_for_month', { p_month: month });
  if (error) throw error;
  return data;
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: recurringKey }),
      queryClient.invalidateQueries({ queryKey: monthDataKeys.all }),
    ]);
}

/**
 * Cria ou altera um fixo. Depois de criar, gera o previsto do mês aberto no app
 * (o banco ignora meses anteriores ao cadastro). Alterações já refletem nos
 * previstos não realizados do mês atual em diante (trigger no banco).
 */
export function useSaveRecurring() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { id?: string; values: TablesInsert<'recurring_items'>; month: MonthKey }) => {
      if (input.id) {
        const { error } = await supabase.from('recurring_items').update(input.values).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('recurring_items').insert(input.values);
        if (error) throw error;
      }
      await generateForMonth(input.month);
    },
    onSuccess: invalidate,
  });
}

export function useDeleteRecurring() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/**
 * Ao abrir um mês no app, gera os fixos dele como previstos. Uma chamada por mês
 * por sessão; o banco garante que nada duplica mesmo assim.
 */
export function useGenerateRecurringOnMonthOpen(month: MonthKey, householdId: string | null) {
  const queryClient = useQueryClient();
  const done = useRef(new Set<string>());

  useEffect(() => {
    if (!householdId) return;
    const key = `${householdId}:${month}`;
    if (done.current.has(key)) return;
    done.current.add(key);

    generateForMonth(month)
      .then((created) => {
        if (created > 0) void queryClient.invalidateQueries({ queryKey: monthDataKeys.all });
      })
      .catch(() => {
        // Sem conexão agora: tenta de novo na próxima vez que o mês abrir.
        done.current.delete(key);
      });
  }, [month, householdId, queryClient]);
}
