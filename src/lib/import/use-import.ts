import { useMutation } from '@tanstack/react-query';

import { useInvalidateLedger, type TransactionInsert } from '@/lib/ledger';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';

import { buildHistoryIndex, type CategoryForMatch, type ExistingTransaction } from './review';

/** Categorias com palavras-chave e histórico de descrições, para sugerir categoria. */
export async function loadImportContext(): Promise<{ categories: CategoryForMatch[]; history: Map<string, string> }> {
  const [categories, history] = await Promise.all([
    supabase.from('categories').select('id, kind, match_keywords').eq('is_active', true),
    supabase.rpc('import_category_history'),
  ]);
  if (categories.error) throw categories.error;
  if (history.error) throw history.error;
  return { categories: categories.data, history: buildHistoryIndex(history.data) };
}

/** Lançamentos que já existem entre duas datas (para marcar duplicados). */
export async function fetchExisting(from: string, to: string): Promise<ExistingTransaction[]> {
  const { data, error } = await supabase.rpc('import_existing', { p_from: from, p_to: to });
  if (error) throw error;
  return data;
}

/** Extrato da conta: um insert só, tudo ou nada. */
export function useImportAccountLines() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (rows: TransactionInsert[]) => {
      const { error } = await supabase.from('transactions').insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: invalidate,
  });
}

export type CardImportItem = {
  description: string;
  amount_cents: number;
  date: string;
  number: number;
  installments: number;
  category_id: string | null;
  responsible: 'owner' | 'shared' | 'third_party';
  third_party_id: string | null;
};

/** Fatura do cartão: cada linha vira compra (parcelas e lançamentos pelo banco). */
export function useImportCardBill() {
  // Inclui a linha do tempo das parcelas (chave dentro de LEDGER).
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (args: { cardId: string; billMonth: string; items: CardImportItem[] }) => {
      const { data, error } = await supabase.rpc('import_card_bill', {
        p_card: args.cardId,
        p_bill_month: args.billMonth,
        p_items: args.items as unknown as Json,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}
