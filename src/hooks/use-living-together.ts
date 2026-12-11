import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { monthDataKeys, useCategories, type Category } from '@/hooks/use-month-data';
import {
  BASELINE_KEYS,
  DEFAULT_CATEGORY_NAMES,
  parseParams,
  SIMULATION_NAME,
  type BaselineKey,
  type SimulationParams,
} from '@/lib/living-together';
import type { MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';

/**
 * Aba Morar juntos. Premissas em simulations.params (uma simulação por casa, pelo nome).
 * A média real de cada linha vem de living_together_baseline: o app não soma lançamentos.
 */

export type Baseline = {
  /** Meses que entraram na média (até 3, só os fechados). */
  months: MonthKey[];
  lines: Record<BaselineKey, number>;
};

export const livingTogetherKeys = {
  simulation: (householdId: string | null) => ['simulation', householdId, SIMULATION_NAME] as const,
  /** Sob monthDataKeys.all: lançamento salvo em qualquer tela atualiza a média. */
  baseline: (groups: Record<BaselineKey, string[]>) => [...monthDataKeys.all, 'living-together', groups] as const,
};

/** Categorias de cada linha: as escolhidas pela casa ou, sem escolha, as do seed pelo nome. */
export function resolveCategoryIds(
  params: SimulationParams,
  categories: Category[],
): Record<BaselineKey, string[]> {
  const expense = categories.filter((c) => c.kind === 'expense');
  const result = {} as Record<BaselineKey, string[]>;
  for (const key of BASELINE_KEYS) {
    const chosen = params.categoryIds[key];
    result[key] = chosen ?? expense.filter((c) => DEFAULT_CATEGORY_NAMES[key].includes(c.name)).map((c) => c.id);
  }
  return result;
}

function useSimulationRow(householdId: string | null) {
  return useQuery({
    queryKey: livingTogetherKeys.simulation(householdId),
    enabled: !!householdId,
    queryFn: async (): Promise<SimulationParams> => {
      const { data, error } = await supabase
        .from('simulations')
        .select('params')
        .eq('household_id', householdId!)
        .eq('name', SIMULATION_NAME)
        .maybeSingle();
      if (error) throw error;
      return parseParams(data?.params);
    },
  });
}

function useBaseline(groups: Record<BaselineKey, string[]> | null) {
  return useQuery({
    queryKey: livingTogetherKeys.baseline(groups ?? { groceries: [], eating_out: [], home: [] }),
    enabled: !!groups,
    // Trocar as categorias não pisca a tabela: mostra a média anterior até a nova chegar.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Baseline> => {
      const { data, error } = await supabase.rpc('living_together_baseline', { p_groups: groups as Json });
      if (error) throw error;
      // jsonb montado em living_together_baseline com exatamente os campos de Baseline.
      const raw = data as unknown as { months: MonthKey[]; lines: Partial<Record<BaselineKey, number>> };
      return {
        months: raw.months,
        lines: {
          groceries: raw.lines.groceries ?? 0,
          eating_out: raw.lines.eating_out ?? 0,
          home: raw.lines.home ?? 0,
        },
      };
    },
  });
}

const SAVE_DELAY_MS = 600;

/**
 * Premissas editáveis com gravação automática: a tela recalcula na hora e o banco
 * recebe a última versão depois de uma pausa curta (slider arrastando não vira 50 gravações).
 */
export function useLivingTogether(householdId: string | null) {
  const queryClient = useQueryClient();
  const stored = useSimulationRow(householdId);
  const categories = useCategories();
  const [draft, setDraft] = useState<SimulationParams | null>(null);
  const params = draft ?? stored.data ?? null;

  const save = useMutation({
    mutationFn: async (next: SimulationParams) => {
      const { error } = await supabase
        .from('simulations')
        .upsert(
          { household_id: householdId!, name: SIMULATION_NAME, params: next as unknown as Json },
          { onConflict: 'household_id,name' },
        );
      if (error) throw error;
      return next;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(livingTogetherKeys.simulation(householdId), next);
    },
  });

  const pending = useRef<SimulationParams | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutate = save.mutate;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current && householdId) {
      mutate(pending.current);
      pending.current = null;
    }
  }, [householdId, mutate]);

  // Saindo da tela com alteração pendente: grava na hora.
  useEffect(() => flush, [flush]);

  const update = useCallback(
    (change: (current: SimulationParams) => SimulationParams) => {
      const base = draft ?? stored.data;
      if (!base) return;
      const next = change(base);
      setDraft(next);
      pending.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [draft, stored.data, flush],
  );

  const groups = useMemo(
    () => (params && categories.data ? resolveCategoryIds(params, categories.data) : null),
    [params, categories.data],
  );
  const baseline = useBaseline(groups);

  return {
    params,
    update,
    groups,
    categories: categories.data ?? [],
    baseline,
    isPending: stored.isPending || categories.isPending || (!!groups && baseline.isPending),
    isError: stored.isError || categories.isError || baseline.isError,
    refetch: () => {
      void stored.refetch();
      void categories.refetch();
      void baseline.refetch();
    },
    saveError: save.isError,
    retrySave: () => params && mutate(params),
  };
}
