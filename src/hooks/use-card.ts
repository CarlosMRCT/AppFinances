import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { monthDataKeys } from '@/hooks/use-month-data';
import { supabase } from '@/lib/supabase';
import type { MonthKey } from '@/lib/month';
import type { Enums, Tables } from '@/types/database';

/**
 * Cartão & Acerto. Fatura, divisão, parcelamentos e acerto vêm prontos das RPCs
 * card_overview e couple_settlement: a tela não soma nada.
 * As chaves ficam sob monthDataKeys.all, então qualquer lançamento salvo atualiza a aba.
 */

export type CreditCard = Tables<'credit_cards'>;
export type ThirdParty = Tables<'third_parties'>;
export type Responsible = Enums<'card_responsible'>;

export type BillItem = {
  installment_id: string;
  purchase_id: string;
  label: string;
  number: number;
  installments: number;
  amount_cents: number;
  responsible: Responsible;
  third_party_id: string | null;
  third_party_name: string | null;
  category_name: string | null;
  purchase_date: string;
};

export type ThirdPartyShare = {
  id: string;
  name: string;
  due_cents: number;
  paid_cents: number;
  /** due - paid. Negativo se pagou a mais (ex.: item trocado de responsável depois). */
  open_cents: number;
  last_paid_on: string | null;
  items: { label: string; amount_cents: number }[];
};

export type InstallmentPlan = {
  purchase_id: string;
  description: string;
  installment_cents: number;
  installments: number;
  paid_count: number;
  progress_bp: number;
  last_bill_month: string;
  responsible: Responsible;
  third_party_id: string | null;
};

/** Formato do jsonb de card_overview. */
export type CardOverview = {
  card: { id: string; name: string; owner_id: string; closing_day: number; due_day: number };
  bill_month: string;
  closing_date: string;
  due_date: string;
  total_cents: number;
  owner_cents: number;
  shared_cents: number;
  third_party_cents: number;
  /** Pontos-base (10000 = 100%). Nulos com fatura zerada. */
  owner_bp: number | null;
  shared_bp: number | null;
  third_party_bp: number | null;
  items: BillItem[];
  third_parties: ThirdPartyShare[];
  plans: InstallmentPlan[];
};

/** Formato do jsonb de couple_settlement. */
export type CoupleSettlement = {
  ready: boolean;
  debtor_id: string | null;
  creditor_id: string | null;
  amount_cents: number;
  advanced: { user_id: string; cents: number }[];
  transferred: { user_id: string; cents: number }[];
  items: {
    id: string;
    date: string;
    description: string;
    amount_cents: number;
    paid_by: string;
    advanced_cents: number;
  }[];
  transfers: { id: string; date: string; description: string; amount_cents: number; from_user: string }[];
};

export const cardKeys = {
  cards: ['cards'] as const,
  thirdParties: ['third-parties'] as const,
  overview: (cardId: string, month: MonthKey) => [...monthDataKeys.all, 'card', cardId, month] as const,
  settlement: (month: MonthKey) => [...monthDataKeys.all, 'settlement', month] as const,
};

/** Mensagens dos raise exception das RPCs do cartão e do acerto. */
const RPC_MESSAGES: Record<string, string> = {
  invalid_card: 'Cartão não encontrado.',
  invalid_purchase: 'Compra não encontrada.',
  invalid_description: 'Informe o estabelecimento.',
  invalid_amount: 'Informe o valor da parcela.',
  invalid_installments: 'Parcelas entre 1 e 72.',
  invalid_third_party: 'Pessoa não encontrada.',
  nothing_to_refund: 'Não há nada em aberto nesta fatura.',
  nothing_to_settle: 'Não há nada a acertar neste mês.',
};

export function cardErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
  return (message && RPC_MESSAGES[message]) || 'Não foi possível salvar. Confira a conexão e tente de novo.';
}

export function useCards() {
  return useQuery({
    queryKey: cardKeys.cards,
    queryFn: async (): Promise<CreditCard[]> => {
      const { data, error } = await supabase.from('credit_cards').select('*').order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export function useThirdParties() {
  return useQuery({
    queryKey: cardKeys.thirdParties,
    queryFn: async (): Promise<ThirdParty[]> => {
      const { data, error } = await supabase.from('third_parties').select('*').order('created_at').order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useCardOverview(cardId: string | null, month: MonthKey) {
  return useQuery({
    queryKey: cardKeys.overview(cardId ?? '', month),
    enabled: !!cardId,
    queryFn: async (): Promise<CardOverview> => {
      const { data, error } = await supabase.rpc('card_overview', { p_card_id: cardId!, p_month: month });
      if (error) throw error;
      return data as unknown as CardOverview;
    },
  });
}

export function useCoupleSettlement(month: MonthKey) {
  return useQuery({
    queryKey: cardKeys.settlement(month),
    queryFn: async (): Promise<CoupleSettlement> => {
      const { data, error } = await supabase.rpc('couple_settlement', { p_month: month });
      if (error) throw error;
      return data as unknown as CoupleSettlement;
    },
  });
}

function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: monthDataKeys.all }),
      queryClient.invalidateQueries({ queryKey: cardKeys.cards }),
      queryClient.invalidateQueries({ queryKey: cardKeys.thirdParties }),
    ]);
}

export type CardInput = { name: string; closingDay: number; dueDay: number; ownerId: string };

/** Cria ou altera o cartão. A chave Pix é de quem recebe a cobrança (o dono, no profile dele). */
export function useSaveCard() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      householdId: string;
      values: CardInput;
      /** undefined = não mexe; string vazia = apaga. Só o próprio profile. */
      myPixKey?: { userId: string; value: string };
    }) => {
      const row = {
        name: input.values.name.trim(),
        closing_day: input.values.closingDay,
        due_day: input.values.dueDay,
        owner_id: input.values.ownerId,
      };
      if (input.id) {
        const { error } = await supabase.from('credit_cards').update(row).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('credit_cards').insert({ ...row, household_id: input.householdId });
        if (error) throw error;
      }
      if (input.myPixKey) {
        const value = input.myPixKey.value.trim();
        const { error } = await supabase
          .from('profiles')
          .update({ pix_key: value === '' ? null : value })
          .eq('id', input.myPixKey.userId);
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['members'] });
    },
  });
}

export type PurchaseInput = {
  cardId: string;
  description: string;
  installmentCents: number;
  installments: number;
  responsible: Responsible;
  categoryId: string | null;
  purchaseDate: string;
};

export function useCreatePurchase() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (input: PurchaseInput) => {
      const { error } = await supabase.rpc('create_card_purchase', {
        p_card_id: input.cardId,
        p_description: input.description.trim(),
        p_installment_cents: input.installmentCents,
        p_installments: input.installments,
        p_responsible: input.responsible,
        p_category_id: input.categoryId,
        p_purchase_date: input.purchaseDate,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useSetResponsible() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async ({ purchaseId, responsible }: { purchaseId: string; responsible: Responsible }) => {
      const { error } = await supabase.rpc('set_card_purchase_responsible', {
        p_purchase_id: purchaseId,
        p_responsible: responsible,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeletePurchase() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (purchaseId: string) => {
      const { error } = await supabase.rpc('delete_card_purchase', { p_purchase_id: purchaseId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** "Mãe pagou": o banco lança o que falta da parte dela como Reembolso. Retorna o valor lançado. */
export function useRegisterThirdPartyPayment() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (input: { cardId: string; billMonth: MonthKey; thirdPartyId: string }) => {
      const { data, error } = await supabase.rpc('register_third_party_payment', {
        p_card_id: input.cardId,
        p_bill_month: input.billMonth,
        p_third_party_id: input.thirdPartyId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

export function useSettleCouple() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (month: MonthKey) => {
      const { error } = await supabase.rpc('settle_couple_month', { p_month: month });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Próximo na etiqueta: Mãe → dono do cartão → Casal → Mãe. */
export function nextResponsible(current: Responsible): Responsible {
  if (current === 'third_party') return 'owner';
  if (current === 'owner') return 'shared';
  return 'third_party';
}
