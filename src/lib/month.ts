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

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function parseDate(date: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Data inválida: ${date}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Soma dias a uma data YYYY-MM-DD (calendário puro, sem fuso). */
export function addDays(date: string, delta: number): string {
  const { year, month, day } = parseDate(date);
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10);
}

/** "2026-12-07" -> "segunda, 7 de dezembro". Hoje e ontem ganham o nome. */
export function formatDayLong(date: string, today: string = todaySaoPaulo()): string {
  const { year, month, day } = parseDate(date);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const label = `${day} de ${MONTH_NAMES[month - 1].toLocaleLowerCase('pt-BR')}`;
  if (date === today) return `Hoje, ${label}`;
  if (date === addDays(today, -1)) return `Ontem, ${label}`;
  return `${weekday.charAt(0).toLocaleUpperCase('pt-BR')}${weekday.slice(1)}, ${label}`;
}

/** "2026-12-07" -> "07/12/2026" */
export function formatDateBR(date: string): string {
  const { year, month, day } = parseDate(date);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** "07/12/2026" -> "2026-12-07"; null se a data não existir. */
export function parseDateBR(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** "2027-01" -> "Jan 2027" */
export function formatMonthShort(month: MonthKey): string {
  const { year, month: m } = parseMonth(month);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${year}`;
}

/** "2027-01" -> "janeiro" */
export function monthNameLower(month: MonthKey): string {
  const { month: m } = parseMonth(month);
  return MONTH_NAMES[m - 1].toLocaleLowerCase('pt-BR');
}

/** "2027-01-03" -> "03/01" */
export function formatDayMonth(date: string): string {
  const { month, day } = parseDate(date);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

/** Digitando só números: 07122026 -> 07/12/2026. */
export function maskDateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Último dia do mês: "2026-02" -> "2026-02-28". */
export function lastDayOfMonth(month: MonthKey): string {
  const { year, month: m } = parseMonth(month);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

/** Hora atual em São Paulo, "HH:MM". */
export function nowTimeSaoPaulo(now: Date = new Date()): string {
  return new Date(now.getTime() + SAO_PAULO_OFFSET_MS).toISOString().slice(11, 16);
}

/** Digitando só números: 0930 -> 09:30. */
export function maskTimeInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** "09:30" válido? */
export function isValidTime(text: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(text.trim());
  return !!match && Number(match[1]) <= 23 && Number(match[2]) <= 59;
}

/** Data YYYY-MM-DD + hora HH:MM em São Paulo -> timestamp ISO com fuso. */
export function toSaoPauloTimestamp(date: string, time: string): string {
  return `${date}T${time}:00-03:00`;
}

/** Timestamp do banco -> data (YYYY-MM-DD) e hora (HH:MM) em São Paulo. */
export function splitSaoPauloTimestamp(timestamp: string): { date: string; time: string } {
  const local = new Date(new Date(timestamp).getTime() + SAO_PAULO_OFFSET_MS).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}
