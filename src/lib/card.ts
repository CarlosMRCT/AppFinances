import { formatBRL } from '@/lib/money';
import { addMonths, monthNameLower, type MonthKey } from '@/lib/month';

/**
 * Prévia, no formulário, da fatura em que a compra cai. Quem decide de verdade
 * é o banco (card_bill_month na migration do cartão): compra no dia do
 * fechamento ou depois vai para a fatura seguinte; dia 31 vira o último dia do mês.
 */
export function previewBillMonth(date: string, closingDay: number): MonthKey {
  const month = date.slice(0, 7);
  const [year, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const day = Number(date.slice(8, 10));
  return day >= Math.min(closingDay, lastDay) ? addMonths(month, 1) : month;
}

/** Texto da cobrança para o terceiro (ex.: Mãe), pronto para o WhatsApp. */
export function chargeMessage(params: {
  name: string;
  billMonth: MonthKey;
  openCents: number;
  paidCents: number;
  items: { label: string; amount_cents: number }[];
  pixKey: string | null;
}): string {
  const greeting = params.name.toLocaleLowerCase('pt-BR') === 'mãe' ? 'mãe' : params.name;
  const lines = [
    `Oi, ${greeting}! Sua parte na fatura de ${monthNameLower(params.billMonth)}: ${formatBRL(params.openCents)}`,
    ...params.items.map((item) => `- ${item.label}: ${formatBRL(item.amount_cents)}`),
  ];
  if (params.paidCents > 0) lines.push(`Já recebido: ${formatBRL(params.paidCents)}`);
  if (params.pixKey) lines.push(`Pix: ${params.pixKey}`);
  return lines.join('\n');
}
