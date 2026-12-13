/**
 * Semáforos das barras. Os percentuais vêm prontos do banco (home_summary,
 * budget_by_category); aqui só se escolhe a cor.
 */
export type BarTone = 'green' | 'amber' | 'coral';

/** Livre para gastar: até 50% verde, de 50% a 70% âmbar, acima de 70% coral. */
export function monthTone(spentPct: number): BarTone {
  if (spentPct <= 50) return 'green';
  if (spentPct <= 70) return 'amber';
  return 'coral';
}

/** Orçamento por categoria: abaixo de 100% verde, de 100% a 149% âmbar, 150% ou mais coral. */
export function budgetTone(spentPct: number): BarTone {
  if (spentPct < 100) return 'green';
  if (spentPct < 150) return 'amber';
  return 'coral';
}

/** "4,7%" */
export function formatPct(pct: number): string {
  return `${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}
