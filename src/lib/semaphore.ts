import type { ColorName } from '@/theme';

/**
 * Cores do semáforo. Os percentuais chegam prontos do banco em pontos-base
 * (10000 = 100%); aqui só se escolhe a cor.
 */

/** Parte já gasta do dinheiro do mês: até 50% verde, até 70% ocre, acima terracota. */
export function spentTone(bp: number): ColorName {
  if (bp > 7000) return 'terracotta';
  if (bp > 5000) return 'ochre';
  return 'forest';
}

/** Orçamento por categoria: abaixo de 100% verde, de 100% a 149% ocre, 150% ou mais terracota. */
export function budgetTone(bp: number): ColorName {
  if (bp >= 15000) return 'terracotta';
  if (bp >= 10000) return 'ochre';
  return 'forest';
}

/** 388 -> "3%"; 12500 -> "125%". Arredonda para baixo, como o extrato. */
export function formatPercent(bp: number): string {
  return `${Math.floor(bp / 100)}%`;
}
