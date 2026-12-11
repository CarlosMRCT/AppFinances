import { useMutation, useQuery } from '@tanstack/react-query';

import { LEDGER, useInvalidateLedger } from '@/lib/ledger';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

/**
 * Acerto do casal. A conta é do banco
 * (supabase/migrations/20261212120000_couple_settlement.sql).
 */

type Fn = Database['public']['Functions'];

export type CoupleSettlement = Fn['couple_settlement']['Returns'][number];
export type CoupleSettlementItem = Fn['couple_settlement_items']['Returns'][number];

export function useCoupleSettlement(month: MonthKey, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'couple-settlement', month],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('couple_settlement', { p_month: month });
      if (error) throw error;
      const row = data[0];
      if (!row) throw new Error('couple_settlement não devolveu linha');
      return row;
    },
  });
}

export function useCoupleSettlementItems(month: MonthKey, enabled = true) {
  return useQuery({
    queryKey: [LEDGER, 'couple-settlement-items', month],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('couple_settlement_items', { p_month: month });
      if (error) throw error;
      return data;
    },
  });
}

/** "Marcar como quitado": grava o acerto e o lançamento do Pix. Devolve o valor. */
export function useSettleCouple() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (month: MonthKey) => {
      const { data, error } = await supabase.rpc('settle_couple', { p_month: month });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}
