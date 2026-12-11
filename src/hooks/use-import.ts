import { useMutation, useQueryClient } from '@tanstack/react-query';

import { attachmentKeys } from '@/hooks/use-attachments';
import { monthDataKeys } from '@/hooks/use-month-data';
import type { ExistingTransaction, HistoryRow } from '@/lib/import/review';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Json, TablesInsert } from '@/types/database';

/**
 * Importação de extrato. Os totais continuam vindo das RPCs do mês: aqui só se
 * grava lançamento. Importados entram realizados e conferidos (reconciled).
 */

export async function fetchCategoryHistory(): Promise<HistoryRow[]> {
  const { data, error } = await supabase.rpc('import_category_history');
  if (error) throw error;
  return data;
}

/** Lançamentos da casa entre duas datas, para marcar duplicados. */
export async function fetchExistingByDate(from: string, to: string): Promise<ExistingTransaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('date, amount_cents, description, kind')
    .gte('date', from)
    .lte('date', to)
    .limit(5000);
  if (error) throw error;
  return data;
}

/** Lançamentos de crédito de um cartão na fatura (competência), para marcar duplicados. */
export async function fetchExistingCardBill(cardId: string, billMonth: MonthKey): Promise<ExistingTransaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('date, amount_cents, description, kind, card_installments!inner(purchase:card_purchases!inner(card_id))')
    .eq('competence_month', billMonth)
    .eq('payment_method', 'credit')
    .eq('card_installments.purchase.card_id', cardId)
    .limit(5000);
  if (error) throw error;
  return data.map(({ date, amount_cents, description, kind }) => ({ date, amount_cents, description, kind }));
}

function useInvalidateAfterImport() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: monthDataKeys.all });
    void queryClient.invalidateQueries({ queryKey: attachmentKeys.all });
  };
}

/** Extrato da conta: um insert só (tudo ou nada). */
export function useImportAccountLines() {
  const invalidate = useInvalidateAfterImport();
  return useMutation({
    mutationFn: async (rows: TablesInsert<'transactions'>[]) => {
      const { error } = await supabase.from('transactions').insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: invalidate,
  });
}

export type CardBillImportItem = {
  description: string;
  amount_cents: number;
  date: string;
  number: number;
  installments: number;
  category_id: string | null;
  responsible: 'owner' | 'shared' | 'third_party';
  third_party_id: string | null;
};

/** Fatura do cartão: cada linha vira compra no cartão (RPC import_card_bill). */
export function useImportCardBill() {
  const invalidate = useInvalidateAfterImport();
  return useMutation({
    mutationFn: async (input: { cardId: string; billMonth: MonthKey; items: CardBillImportItem[] }) => {
      const { data, error } = await supabase.rpc('import_card_bill', {
        p_card_id: input.cardId,
        p_bill_month: input.billMonth,
        p_items: input.items as unknown as Json,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}
