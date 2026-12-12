import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  AVERAGE_CATEGORY_KEYS,
  AVERAGE_MONTHS,
  parseParams,
  type AverageCategoryKey,
  type LivingTogetherParams,
} from '@/lib/living-together';
import { currentMonth } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

const SIMULATION_KIND = 'living_together';
export const MOVING_BOX_NAME = 'Mudança';

type Household = { id: string; agreementNote: string };

/** Casa do usuário logado; cria uma (com categorias padrão) no primeiro acesso. */
export function useHousehold() {
  return useQuery({
    queryKey: ['household'],
    queryFn: async (): Promise<Household> => {
      const { data: id, error } = await supabase.rpc('ensure_household');
      if (error) throw error;
      const { data, error: selectError } = await supabase
        .from('households')
        .select('id, agreement_note')
        .eq('id', id as string)
        .single();
      if (selectError) throw selectError;
      return { id: data.id as string, agreementNote: data.agreement_note as string };
    },
  });
}

export function useUpdateAgreementNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ householdId, note }: { householdId: string; note: string }) => {
      const { error } = await supabase.from('households').update({ agreement_note: note }).eq('id', householdId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['household'] }),
  });
}

/** Média real dos últimos meses fechados nas categorias Mercado, Comida fora e Casa. */
export function useCategoryAverages() {
  const month = currentMonth();
  return useQuery({
    queryKey: ['category-averages', month, AVERAGE_MONTHS],
    queryFn: async (): Promise<Record<AverageCategoryKey, number>> => {
      const { data, error } = await supabase.rpc('my_category_monthly_average', {
        p_system_keys: [...AVERAGE_CATEGORY_KEYS],
        p_current_month: month,
        p_months: AVERAGE_MONTHS,
      });
      if (error) throw error;
      const result: Record<AverageCategoryKey, number> = { groceries: 0, dining_out: 0, home: 0 };
      for (const row of (data ?? []) as { system_key: string; average_cents: number }[]) {
        if ((AVERAGE_CATEGORY_KEYS as readonly string[]).includes(row.system_key)) {
          result[row.system_key as AverageCategoryKey] = row.average_cents;
        }
      }
      return result;
    },
  });
}

export function useSimulationParams() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['simulation', SIMULATION_KIND, userId],
    enabled: !!userId,
    queryFn: async (): Promise<LivingTogetherParams> => {
      const { data, error } = await supabase
        .from('simulations')
        .select('params')
        .eq('user_id', userId as string)
        .eq('kind', SIMULATION_KIND)
        .maybeSingle();
      if (error) throw error;
      return parseParams(data?.params);
    },
  });
}

export function useSaveSimulationParams() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async ({ householdId, params }: { householdId: string; params: LivingTogetherParams }) => {
      const { error } = await supabase.from('simulations').upsert(
        {
          household_id: householdId,
          user_id: userId,
          kind: SIMULATION_KIND,
          params,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,kind' },
      );
      if (error) throw error;
      return params;
    },
    onSuccess: (params) => queryClient.setQueryData(['simulation', SIMULATION_KIND, userId], params),
  });
}

type SavingsBox = { id: string; monthlyTargetCents: number };

/** Caixinha "Mudança" do usuário logado, se já existir. */
export function useMovingBox() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['savings-box', MOVING_BOX_NAME, userId],
    enabled: !!userId,
    queryFn: async (): Promise<SavingsBox | null> => {
      const { data, error } = await supabase
        .from('savings_boxes')
        .select('id, monthly_target_cents')
        .eq('owner_id', userId as string)
        .eq('name', MOVING_BOX_NAME)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ? { id: data.id as string, monthlyTargetCents: data.monthly_target_cents as number } : null;
    },
  });
}

/** Cria a caixinha "Mudança" com a meta mensal, ou atualiza a meta se ela já existir. */
export function useSaveMovingBox() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async ({
      householdId,
      existingId,
      monthlyTargetCents,
    }: {
      householdId: string;
      existingId: string | null;
      monthlyTargetCents: number;
    }) => {
      const { error } = existingId
        ? await supabase
            .from('savings_boxes')
            .update({ monthly_target_cents: monthlyTargetCents })
            .eq('id', existingId)
        : await supabase.from('savings_boxes').insert({
            household_id: householdId,
            owner_id: userId,
            name: MOVING_BOX_NAME,
            monthly_target_cents: monthlyTargetCents,
          });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['savings-box'] }),
  });
}
