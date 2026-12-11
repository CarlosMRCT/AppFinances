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
  return `${MONTH_NAMES[m - 1] ?? ""} ${year}`;
}

export function isMonthKey(value: string | null): value is MonthKey {
  return value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** "2026-12" -> "dezembro" (para usar no meio de frases). */
export function monthName(month: MonthKey): string {
  return formatMonth(month).split(' ')[0]!.toLowerCase();
}

const DAY_FORMAT = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const WEEKDAY_FORMAT = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });

/**
 * "2026-12-10" -> "quinta-feira, 10 de dezembro"; hoje e ontem (em São Paulo)
 * viram "hoje, 11 de dezembro" e "ontem, 10 de dezembro".
 * A data é só calendário: formata em UTC para o fuso do aparelho não trocar o dia.
 */
export function formatDayLong(date: string, now: Date = new Date()): string {
  const d = new Date(`${date}T12:00:00Z`);
  const today = todaySaoPaulo(now);
  const yesterday = todaySaoPaulo(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const prefix = date === today ? 'hoje' : date === yesterday ? 'ontem' : WEEKDAY_FORMAT.format(d);
  return `${prefix}, ${DAY_FORMAT.format(d)}`;
}

/** "2027-01" -> "Jan 2027" */
export function formatMonthShort(month: MonthKey): string {
  const [name = '', year = ''] = formatMonth(month).split(' ');
  return `${name.slice(0, 3)} ${year}`;
}

/** "2027-01-03" -> "03/01" */
export function formatDayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "2027-05" visto de "2026-12" -> "maio de 2027"; no mesmo ano, só "maio". */
export function monthNameFrom(month: MonthKey, from: MonthKey): string {
  return month.slice(0, 4) === from.slice(0, 4) ? monthName(month) : `${monthName(month)} de ${month.slice(0, 4)}`;
}

/** Soma dias a uma data YYYY-MM-DD (calendário, sem fuso). */
export function addDays(date: string, delta: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
