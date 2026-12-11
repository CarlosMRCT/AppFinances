import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Database } from '@/types/database';

/**
 * Leitura e escrita dos lançamentos. Todo número exibido vem de RPC do banco
 * (supabase/migrations/20261211190000_home.sql); aqui não se soma nada.
 */

type Fn = Database['public']['Functions'];
type Enums = Database['public']['Enums'];

export type HomeSummary = Fn['home_summary']['Returns'][number];
export type MonthEntry = Fn['month_entries']['Returns'][number];
export type BudgetLine = Fn['budget_by_category']['Returns'][number];
export type Suggestion = Fn['description_suggestions']['Returns'][number];
export type PaymentMethod = Enums['payment_method'];
export type TransactionStatus = Enums['transaction_status'];
export type TransactionInsert = Database['public']['Tables']['transactions']['Insert'];

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  debit: 'Débito',
  pix: 'PIX',
  credit: 'Crédito',
  savings: 'Caixinha',
  cash: 'Dinheiro',
};

/** Raiz das chaves de tudo que muda quando um lançamento muda. */
export const LEDGER = 'ledger';

export function useHomeSummary(month: MonthKey, personId: string | null, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'summary', month, personId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('home_summary', { p_month: month, p_person: personId });
      if (error) throw error;
      const row = data[0];
      if (!row) throw new Error('home_summary não devolveu linha');
      return row;
    },
  });
}

export function useMonthEntries(
  month: MonthKey,
  personId: string | null,
  status: TransactionStatus | null,
  enabled = true,
) {
  return useQuery({
    queryKey: [LEDGER, 'entries', month, personId, status],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('month_entries', {
        p_month: month,
        p_person: personId,
        p_status: status,
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useBudgetByCategory(month: MonthKey, personId: string | null, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'budget', month, personId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('budget_by_category', { p_month: month, p_person: personId });
      if (error) throw error;
      return data;
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, kind')
        .eq('is_active', true)
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useSavingsBoxes() {
  return useQuery({
    queryKey: ['savings-boxes'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('savings_boxes')
        .select('id, name, institution, owner_id')
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export type RecurringItem = {
  id: string;
  description: string;
  amount_cents: number;
  day_of_month: number;
  payment_method: PaymentMethod;
  scope: Enums['transaction_scope'];
  owner_id: string;
  category_id: string | null;
  is_active: boolean;
  categories: { name: string } | null;
};

/** Fixos da casa. Ativos primeiro, por dia do mês. */
export function useRecurringItems() {
  return useQuery({
    queryKey: ['recurring-items'],
    queryFn: async (): Promise<RecurringItem[]> => {
      const { data, error } = await supabase
        .from('recurring_items')
        .select(
          'id, description, amount_cents, day_of_month, payment_method, scope, owner_id, category_id, is_active, categories(name)',
        )
        .order('is_active', { ascending: false })
        .order('day_of_month')
        .order('description');
      if (error) throw error;
      return data;
    },
  });
}

export type RecurringValues = Omit<RecurringItem, 'id' | 'categories'>;

function useInvalidateRecurring() {
  const client = useQueryClient();
  const invalidateLedger = useInvalidateLedger();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['recurring-items'] }),
      // O mês aberto gera de novo: um fixo novo vira previsto sem esperar o próximo mês.
      client.invalidateQueries({ queryKey: ['recurring-generate'] }),
      invalidateLedger(),
    ]);
}

export function useSaveRecurring() {
  const invalidate = useInvalidateRecurring();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: RecurringValues }) => {
      const { error } = id
        ? await supabase.from('recurring_items').update(values).eq('id', id)
        : await supabase.from('recurring_items').insert(values);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteRecurring() {
  const invalidate = useInvalidateRecurring();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/**
 * Ao abrir um mês, os fixos ativos viram previstos. O banco garante que cada
 * fixo gera uma vez por mês, então chamar de novo não duplica nada.
 */
export function useGenerateRecurring(month: MonthKey, enabled: boolean) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['recurring-generate', month],
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('generate_recurring', { p_month: month });
      if (error) throw error;
      if (data > 0) await client.invalidateQueries({ queryKey: [LEDGER] });
      return data;
    },
  });
}

export function useDescriptionSuggestions(query: string) {
  const term = query.trim();
  return useQuery({
    queryKey: ['suggestions', term.toLowerCase()],
    enabled: term.length >= 2,
    staleTime: 60 * 1000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('description_suggestions', { p_query: term, p_limit: 4 });
      if (error) throw error;
      return data;
    },
  });
}

export function useInvalidateLedger() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: [LEDGER] }),
      client.invalidateQueries({ queryKey: ['suggestions'] }),
    ]);
}

export function useSaveTransaction() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    /** Devolve o id do lançamento (novo ou editado), para ligar anexos. */
    mutationFn: async ({ id, values }: { id?: string; values: TransactionInsert }): Promise<string> => {
      if (id) {
        const { error } = await supabase.from('transactions').update(values).eq('id', id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await supabase.from('transactions').insert(values).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: invalidate,
  });
}

/** Dar baixa num previsto: vira realizado com o valor que de fato aconteceu. */
export function useSettlePlanned() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async ({ id, amountCents, date }: { id: string; amountCents: number; date: string }) => {
      const { error } = await supabase
        .from('transactions')
        .update({ status: 'done', amount_cents: amountCents, date })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Valores esperados por categoria gravados para um mês e uma visão (owner nulo = casal). */
export function useBudgets(month: MonthKey, ownerId: string | null, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'budgets-raw', month, ownerId],
    enabled,
    queryFn: async () => {
      let query = supabase.from('budgets').select('category_id, expected_cents').eq('month', month);
      query = ownerId ? query.eq('owner_id', ownerId) : query.is('owner_id', null);
      const { data, error } = await query;
      if (error) throw error;
      return new Map(data.map((b) => [b.category_id, b.expected_cents]));
    },
  });
}

export function useSetBudget() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (args: { month: MonthKey; ownerId: string | null; categoryId: string; cents: number }) => {
      const { error } = await supabase.rpc('set_budget', {
        p_month: args.month,
        p_owner: args.ownerId,
        p_category: args.categoryId,
        p_expected_cents: args.cents,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useCopyBudgets() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async ({ month, ownerId }: { month: MonthKey; ownerId: string | null }) => {
      const { data, error } = await supabase.rpc('copy_budgets_from_previous_month', {
        p_month: month,
        p_owner: ownerId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}
