import { useMutation, useQuery } from '@tanstack/react-query';

import { LEDGER, useInvalidateLedger } from '@/lib/ledger';
import { formatBRL } from '@/lib/money';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

/**
 * Conferência com o banco, sempre de quem está logado (a RLS de
 * monthly_reconciliations só mostra o próprio). Saldos, diferença e projeção
 * vêm das RPCs de supabase/migrations/20261212130000_savings_and_reconciliation.sql.
 */

type Fn = Database['public']['Functions'];

export type Reconciliation = Fn['reconciliation']['Returns'][number];
export type AccountLine = Fn['account_lines']['Returns'][number];

export function useReconciliation(month: MonthKey, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'reconciliation', month],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('reconciliation', { p_month: month });
      if (error) throw error;
      const row = data[0];
      if (!row) throw new Error('reconciliation não devolveu linha');
      return row;
    },
  });
}

export function useAccountLines(month: MonthKey, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'account-lines', month],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('account_lines', { p_month: month });
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveReconciliation() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (args: {
      month: MonthKey;
      openingCents: number;
      bankCents: number | null;
      /** ISO 8601. Nulo com saldo informado = agora. */
      bankAt: string | null;
    }) => {
      const { error } = await supabase.rpc('save_reconciliation', {
        p_month: args.month,
        p_opening_balance_cents: args.openingCents,
        p_bank_balance_cents: args.bankCents,
        p_bank_balance_at: args.bankAt,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Marca ou desmarca um lançamento como conferido com o extrato. */
export function useSetReconciled() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async ({ id, reconciled }: { id: string; reconciled: boolean }) => {
      const { error } = await supabase.from('transactions').update({ reconciled }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Texto curto do estado da conferência, para a linha do card principal. */
export function reconciliationStatus(rec: Reconciliation): { text: string; tone: 'forest' | 'terracotta' | 'soft' } {
  if (!rec.has_record) return { text: 'Informe o saldo inicial', tone: 'soft' };
  if (rec.difference_cents === null) return { text: 'Falta o saldo do banco', tone: 'soft' };
  if (rec.difference_cents === 0) return { text: 'Tudo certo com o banco', tone: 'forest' };
  return { text: `Diferença de ${formatBRL(Math.abs(rec.difference_cents))}`, tone: 'terracotta' };
}
