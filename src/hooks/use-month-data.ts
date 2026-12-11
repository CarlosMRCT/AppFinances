import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Database, Enums, Tables, TablesInsert, TablesUpdate } from '@/types/database';

/**
 * Dados da aba Início. Todo total, parte e percentual vem das RPCs da migration
 * 20261211180000_home_summary.sql. O app só exibe: não soma lançamentos.
 */

type Functions = Database['public']['Functions'];
export type Movement = Functions['month_movements']['Returns'][number];
export type CategoryBudgetLine = Functions['category_budget']['Returns'][number];
export type DescriptionSuggestion = Functions['description_suggestions']['Returns'][number];
export type Transaction = Tables<'transactions'>;
export type Category = Tables<'categories'>;
export type MovementFilter = 'all' | Enums<'transaction_status'>;

/** Formato do jsonb devolvido por home_summary. */
export type HomeSummary = {
  month: string;
  person_id: string | null;
  income_cents: number;
  savings_in_cents: number;
  savings_out_cents: number;
  base_cents: number;
  spent_cents: number;
  planned_cents: number;
  committed_cents: number;
  free_cents: number;
  /** Pontos-base (10000 = 100%). Nulo quando não há base no mês. */
  spent_bp: number | null;
  committed_bp: number | null;
  savings: { balance_cents: number; box_count: number; institution: string | null };
  settlement: { debtor_id: string | null; creditor_id: string | null; amount_cents: number };
  fixed: {
    total_cents: number;
    count: number;
    items: { id: string; description: string; day_of_month: number; amount_cents: number }[];
  };
  /** Conferência de quem está logado. checked = saldo do banco informado e diferença zero. */
  reconciliation: {
    checked: boolean;
    informed: boolean;
    /** banco - calculado. Nulo sem saldo do banco. */
    difference_cents: number | null;
    checked_at: string | null;
  };
};

/** Raiz das chaves: qualquer lançamento salvo invalida tudo que depende do mês. */
const MONTH_DATA = 'month-data';

export const monthDataKeys = {
  all: [MONTH_DATA] as const,
  summary: (month: MonthKey, person: string | null) => [MONTH_DATA, 'summary', month, person] as const,
  movements: (month: MonthKey, person: string | null, filter: MovementFilter) =>
    [MONTH_DATA, 'movements', month, person, filter] as const,
  budget: (month: MonthKey, person: string | null) => [MONTH_DATA, 'budget', month, person] as const,
  suggestions: (query: string) => [MONTH_DATA, 'suggestions', query] as const,
  transaction: (id: string) => [MONTH_DATA, 'transaction', id] as const,
};

export function useHomeSummary(month: MonthKey, person: string | null) {
  return useQuery({
    queryKey: monthDataKeys.summary(month, person),
    queryFn: async (): Promise<HomeSummary> => {
      const { data, error } = await supabase.rpc('home_summary', { p_month: month, p_person: person });
      if (error) throw error;
      // jsonb montado em home_summary com exatamente os campos de HomeSummary.
      return data as unknown as HomeSummary;
    },
  });
}

export function useMonthMovements(month: MonthKey, person: string | null, filter: MovementFilter) {
  return useQuery({
    queryKey: monthDataKeys.movements(month, person, filter),
    queryFn: async (): Promise<Movement[]> => {
      const { data, error } = await supabase.rpc('month_movements', {
        p_month: month,
        p_person: person,
        p_status: filter === 'all' ? null : filter,
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useCategoryBudget(month: MonthKey, person: string | null) {
  return useQuery({
    queryKey: monthDataKeys.budget(month, person),
    queryFn: async (): Promise<CategoryBudgetLine[]> => {
      const { data, error } = await supabase.rpc('category_budget', { p_month: month, p_person: person });
      if (error) throw error;
      return data;
    },
  });
}

export function useDescriptionSuggestions(query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: monthDataKeys.suggestions(trimmed.toLocaleLowerCase('pt-BR')),
    enabled: trimmed.length >= 2,
    staleTime: 30_000,
    queryFn: async (): Promise<DescriptionSuggestion[]> => {
      const { data, error } = await supabase.rpc('description_suggestions', { p_query: trimmed, p_limit: 3 });
      if (error) throw error;
      return data;
    },
  });
}

/** Categorias ativas da casa, na ordem definida pelo usuário. */
export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return data;
    },
  });
}

export async function fetchTransaction(id: string): Promise<Transaction> {
  const { data, error } = await supabase.from('transactions').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

/** Primeira caixinha da pessoa, para ligar o savings_in a ela. Null se ainda não cadastrou. */
export async function fetchSavingsBoxId(ownerId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('savings_boxes')
    .select('id')
    .eq('owner_id', ownerId)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

function useInvalidateMonthData() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: monthDataKeys.all });
}

export function useSaveTransaction() {
  const invalidate = useInvalidateMonthData();
  return useMutation({
    /** Devolve o id do lançamento (novo ou alterado), para ligar anexos. */
    mutationFn: async (input: { id?: string; values: TablesInsert<'transactions'> }): Promise<string> => {
      if (input.id) {
        const { error } = await supabase.from('transactions').update(input.values).eq('id', input.id);
        if (error) throw error;
        return input.id;
      }
      const { data, error } = await supabase.from('transactions').insert(input.values).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: invalidate,
  });
}

export function useUpdateTransaction() {
  const invalidate = useInvalidateMonthData();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: TablesUpdate<'transactions'> }) => {
      const { error } = await supabase.from('transactions').update(values).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateMonthData();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
