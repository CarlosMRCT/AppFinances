import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { LEDGER, useInvalidateLedger } from '@/lib/ledger';
import { addMonths, type MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

/**
 * Cartão: fatura, compras e parcelas. Totais e percentuais vêm das RPCs de
 * supabase/migrations/20261212110000_card.sql; aqui não se soma nada.
 */

type Fn = Database['public']['Functions'];

export type CardBill = Fn['card_bill']['Returns'][number];
export type CardBillItem = Fn['card_bill_items']['Returns'][number];
export type ActiveInstallment = Fn['card_active_installments']['Returns'][number];
export type CardResponsible = Database['public']['Enums']['card_responsible'];

/** Ordem do toque na etiqueta: Mãe → dono do cartão → Casal → Mãe. */
export const NEXT_RESPONSIBLE: Record<CardResponsible, CardResponsible> = {
  third_party: 'owner',
  owner: 'shared',
  shared: 'third_party',
};

export function useCards() {
  return useQuery({
    queryKey: ['cards'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('credit_cards')
        .select('id, name, closing_day, due_day, owner_id')
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (values: { name: string; closing_day: number; due_day: number }) => {
      const { data, error } = await supabase.from('credit_cards').insert(values).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['cards'] }),
  });
}

export function useThirdParties() {
  return useQuery({
    queryKey: ['third-parties'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from('third_parties').select('id, name').order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** Terceiro da casa para a coluna "Mãe". Se ainda não existir, cria "Mãe". */
export function useEnsureThirdParty() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (existing: string | null | undefined) => {
      if (existing) return existing;
      const { data, error } = await supabase.from('third_parties').insert({ name: 'Mãe' }).select('id').single();
      if (error) throw error;
      await client.invalidateQueries({ queryKey: ['third-parties'] });
      return data.id;
    },
  });
}

export function useCardBill(cardId: string | undefined, month: MonthKey) {
  return useQuery({
    queryKey: [LEDGER, 'card-bill', cardId, month],
    enabled: Boolean(cardId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('card_bill', { p_card: cardId!, p_month: month });
      if (error) throw error;
      const row = data[0];
      if (!row) throw new Error('card_bill não devolveu linha');
      return row;
    },
  });
}

export function useCardBillItems(cardId: string | undefined, month: MonthKey) {
  return useQuery({
    queryKey: [LEDGER, 'card-bill-items', cardId, month],
    enabled: Boolean(cardId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('card_bill_items', { p_card: cardId!, p_month: month });
      if (error) throw error;
      return data;
    },
  });
}

export function useActiveInstallments(cardId: string | undefined, month: MonthKey) {
  return useQuery({
    queryKey: [LEDGER, 'card-installments', cardId, month],
    enabled: Boolean(cardId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('card_active_installments', { p_card: cardId!, p_month: month });
      if (error) throw error;
      return data;
    },
  });
}

export type CardPurchaseInput = {
  cardId: string;
  description: string;
  installmentCents: number;
  installments: number;
  responsible: CardResponsible;
  thirdPartyId: string | null;
  categoryId: string | null;
  purchaseDate: string;
};

export function useAddCardPurchase() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (input: CardPurchaseInput) => {
      const { error } = await supabase.rpc('add_card_purchase', {
        p_card: input.cardId,
        p_description: input.description,
        p_installment_cents: input.installmentCents,
        p_installments: input.installments,
        p_responsible: input.responsible,
        p_third_party: input.thirdPartyId,
        p_category: input.categoryId,
        p_purchase_date: input.purchaseDate,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Troca o responsável da compra inteira (todas as parcelas). */
export function useSetResponsible() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async (args: { purchaseId: string; responsible: CardResponsible; thirdPartyId: string | null }) => {
      const { error } = await supabase
        .from('card_purchases')
        .update({
          responsible: args.responsible,
          third_party_id: args.responsible === 'third_party' ? args.thirdPartyId : null,
        })
        .eq('id', args.purchaseId);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** "Mãe pagou": o banco registra o reembolso do que falta e devolve o valor. */
export function useRegisterThirdPartyPayment() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async ({ cardId, month }: { cardId: string; month: MonthKey }) => {
      const { data, error } = await supabase.rpc('register_third_party_payment', { p_card: cardId, p_month: month });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

export function useSavePixKey() {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: async ({ userId, pixKey }: { userId: string; pixKey: string }) => {
      const { error } = await supabase
        .from('profiles')
        .update({ pix_key: pixKey.trim() || null })
        .eq('id', userId);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/**
 * Mês da fatura em que cai uma compra (mesma regra de card_bill_month no
 * banco): no dia do fechamento ou depois, vai para a fatura seguinte. Só para
 * a dica do formulário; quem grava o mês é o banco.
 */
export function billMonthFor(closingDay: number, date: string): MonthKey {
  const month = date.slice(0, 7);
  const day = Number(date.slice(8, 10));
  const [year = 0, m = 1] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return day >= Math.min(closingDay, lastDay) ? addMonths(month, 1) : month;
}
