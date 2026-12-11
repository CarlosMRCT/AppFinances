/**
 * Semáforos das barras. Os percentuais vêm prontos do banco (home_summary,
 * budget_by_category); aqui só se escolhe a cor.
 */
export type BarTone = 'forest' | 'ochre' | 'terracotta';

/** Livre para gastar: até 50% verde, de 50% a 70% ocre, acima de 70% terracota. */
export function monthTone(spentPct: number): BarTone {
  if (spentPct <= 50) return 'forest';
  if (spentPct <= 70) return 'ochre';
  return 'terracotta';
}

/** Orçamento por categoria: abaixo de 100% verde, de 100% a 149% ocre, 150% ou mais terracota. */
export function budgetTone(spentPct: number): BarTone {
  if (spentPct < 100) return 'forest';
  if (spentPct < 150) return 'ochre';
  return 'terracotta';
}

/** "4,7%" */
export function formatPct(pct: number): string {
  return `${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}
