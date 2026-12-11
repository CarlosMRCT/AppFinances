/**
 * Mês de competência no formato YYYY-MM, no fuso America/Sao_Paulo.
 * O Brasil não tem horário de verão desde 2019, então o fuso é fixo em UTC-3.
 */

export type MonthKey = string; // YYYY-MM

const SAO_PAULO_OFFSET_MS = -3 * 60 * 60 * 1000;

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** Data de hoje em São Paulo, no formato YYYY-MM-DD. */
export function todaySaoPaulo(now: Date = new Date()): string {
  return new Date(now.getTime() + SAO_PAULO_OFFSET_MS).toISOString().slice(0, 10);
}

export function currentMonth(now: Date = new Date()): MonthKey {
  return todaySaoPaulo(now).slice(0, 7);
}

function parseMonth(month: MonthKey): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error(`Mês inválido: ${month}`);
  return { year: Number(match[1]), month: Number(match[2]) };
}

export function addMonths(month: MonthKey, delta: number): MonthKey {
  const { year, month: m } = parseMonth(month);
  const index = year * 12 + (m - 1) + delta;
  const newYear = Math.floor(index / 12);
  const newMonth = (index % 12) + 1;
  return `${newYear}-${String(newMonth).padStart(2, '0')}`;
}

/** "2026-12" -> "Dezembro 2026" */
export function formatMonth(month: MonthKey): string {
  const { year, month: m } = parseMonth(month);
  return `${MONTH_NAMES[m - 1]} ${year}`;
}

/**
 * Situação do mês no seletor. Provisório: meses anteriores ao atual contam como fechados.
 * Quando existir o fechamento de mês no banco, trocar por esse dado.
 */
export function monthStatus(month: MonthKey, today: MonthKey = currentMonth()): 'em aberto' | 'fechado' {
  return month < today ? 'fechado' : 'em aberto';
}
