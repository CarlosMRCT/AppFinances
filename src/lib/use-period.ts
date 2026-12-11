import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

import { COUPLE, useHousehold } from '@/lib/household';
import { addMonths, currentMonth, isMonthKey, type MonthKey } from '@/lib/month';

/**
 * Mês e visão ficam na URL (?mes=2026-12&visao=casal), para um link abrir
 * no mesmo lugar. Valores inválidos ou ausentes caem no mês atual e no casal.
 */
export function usePeriod() {
  const [params, setParams] = useSearchParams();
  const { members, ready } = useHousehold();

  const rawMonth = params.get('mes');
  const month: MonthKey = isMonthKey(rawMonth) ? rawMonth : currentMonth();

  const rawView = params.get('visao');
  const people = [...members, COUPLE];
  const person = people.find((p) => p.slug === rawView) ?? COUPLE;

  const update = useCallback(
    (key: 'mes' | 'visao', value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return {
    /** false enquanto os membros da casa carregam: a visão da URL ainda não foi resolvida. */
    ready,
    month,
    // Provisório: até existir o fechamento de mês no banco, mês passado conta como fechado.
    closed: month < currentMonth(),
    person,
    /** user_id da pessoa da visão; null no Casal. É o p_person das RPCs. */
    personId: person.id ?? null,
    people,
    setMonth: (m: MonthKey) => update('mes', m),
    previousMonth: () => update('mes', addMonths(month, -1)),
    nextMonth: () => update('mes', addMonths(month, 1)),
    setView: (slug: string) => update('visao', slug),
  };
}
