/**
 * Pré-visualização da importação: categoria sugerida, duplicados e Pix de ida e volta.
 * Funções puras: recebem as linhas lidas e o que já existe no banco.
 */

import type { ParsedLine } from './parse';
import { isCardBillPayment, looksLikePix } from './parse';
import { descriptionKey, normalizeText } from './text';

export type Direction = 'in' | 'out';

/** Por que a linha vem desmarcada. */
export type ReviewFlag = 'duplicate' | 'pix_pair' | 'card_payment' | 'card_credit' | null;

export type ReviewItem = {
  key: string;
  date: string;
  /** Descrição limpa, como será gravada. */
  description: string;
  /** Descrição como veio do banco. */
  original: string;
  /** Sempre positivo. */
  amountCents: number;
  direction: Direction;
  installment: ParsedLine['installment'];
  method: 'pix' | 'debit';
  categoryId: string | null;
  categorySource: 'history' | 'keyword' | null;
  /**
   * De quem é. Conta: user_id do membro ou 'casal'.
   * Fatura: 'owner' | 'shared' | 'tp:<id do terceiro>'.
   */
  whose: string;
  include: boolean;
  flag: ReviewFlag;
};

export type CategoryForMatch = { id: string; kind: 'income' | 'expense'; match_keywords: string[] };
export type HistoryRow = { description: string; kind: string; category_id: string | null; uses: number };
export type ExistingTransaction = { date: string; amount_cents: number; description: string; kind: string };

// ---------------------------------------------------------------------------
// Descrição
// ---------------------------------------------------------------------------

const PREFIXES: [RegExp, string][] = [
  [/^transfer[eê]ncia (enviada|recebida) pelo pix\s*(?:-\s*)?/i, 'Pix $1 · '],
  [/^compra no d[eé]bito( via nupay)?\s*(?:-\s*)?/i, ''],
  [/^compra no cr[eé]dito\s*(?:-\s*)?/i, ''],
  [/^pagamento de boleto efetuado\s*(?:-\s*)?/i, 'Boleto · '],
  [/^transfer[eê]ncia (enviada|recebida)\s*(?:-\s*)?/i, 'Transferência $1 · '],
];

/**
 * "Transferência enviada pelo Pix - Fulano - •••.123.456-•• - BANCO X" -> "Pix enviada · Fulano".
 * Tira o prefixo do Nubank e o que vem depois do nome (CPF mascarado, banco, agência).
 */
export function cleanBankDescription(raw: string): string {
  for (const [re, replacement] of PREFIXES) {
    const match = re.exec(raw);
    if (match) {
      const rest = (raw.slice(match[0].length).split(/\s+-\s+/)[0] ?? '').trim();
      const label = replacement.replace('$1', (match[1] ?? '').toLowerCase());
      const cleaned = `${label}${rest}`
        .replace(/^Pix enviada/, 'Pix enviado')
        .replace(/^Pix recebida/, 'Pix recebido')
        .trim();
      return cleaned.replace(/·\s*$/, '').trim() || raw.trim();
    }
  }
  return raw.trim();
}

// ---------------------------------------------------------------------------
// Categoria
// ---------------------------------------------------------------------------

function keywordMatches(text: string, keyword: string): boolean {
  if (keyword === '') return false;
  // Palavra curta ("99", "c&a") só casa inteira, senão "99" pegaria "R$ 1999".
  if (keyword.length <= 3) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(text);
  }
  return text.includes(keyword);
}

/** Palavra mais longa que casar vence ("99food" ganha de "99"). */
export function categoryByKeywords(
  description: string,
  kind: 'income' | 'expense',
  categories: CategoryForMatch[],
): string | null {
  const text = normalizeText(description);
  let best: { id: string; length: number } | null = null;
  for (const category of categories) {
    if (category.kind !== kind) continue;
    for (const raw of category.match_keywords) {
      const keyword = normalizeText(raw);
      if (keywordMatches(text, keyword) && (!best || keyword.length > best.length)) {
        best = { id: category.id, length: keyword.length };
      }
    }
  }
  return best?.id ?? null;
}

/** Descrição -> categoria mais usada no histórico, por tipo. */
export function buildHistoryIndex(rows: HistoryRow[]): Map<string, string> {
  const best = new Map<string, { id: string; uses: number }>();
  for (const row of rows) {
    if (!row.category_id) continue;
    const key = `${row.kind}|${descriptionKey(row.description).replace(/\s\d{1,2}\/\d{1,2}$/, '')}`;
    const current = best.get(key);
    if (!current || row.uses > current.uses) best.set(key, { id: row.category_id, uses: row.uses });
  }
  return new Map([...best].map(([key, value]) => [key, value.id]));
}

// ---------------------------------------------------------------------------
// Montagem
// ---------------------------------------------------------------------------

type BuildContext = {
  isCard: boolean;
  categories: CategoryForMatch[];
  history: Map<string, string>;
  existing: ExistingTransaction[];
  /** Padrão de "de quem é": user_id de quem importou (conta) ou 'owner' (fatura). */
  defaultWhose: string;
};

/** Dias de distância aceitos para juntar um Pix que entrou com um que saiu. */
const PIX_PAIR_MAX_DAYS = 3;

function dayDiff(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

export function buildReviewItems(lines: ParsedLine[], ctx: BuildContext): ReviewItem[] {
  const existingKeys = new Set(
    ctx.existing.map((t) =>
      ctx.isCard
        ? `${t.amount_cents}|${descriptionKey(t.description)}`
        : `${t.date}|${t.amount_cents}|${descriptionKey(t.description)}`,
    ),
  );

  const items: ReviewItem[] = lines.map((line, index) => {
    const direction: Direction = line.amountCents > 0 ? 'in' : 'out';
    const amountCents = Math.abs(line.amountCents);
    const description = cleanBankDescription(line.description).slice(0, ctx.isCard ? 110 : 200);
    const kind = direction === 'in' ? 'income' : 'expense';

    const historyKey = `${kind}|${descriptionKey(description)}`;
    const fromHistory = ctx.history.get(historyKey) ?? null;
    const fromKeywords = fromHistory ? null : categoryByKeywords(line.description, kind, ctx.categories);

    const label = line.installment ? `${description} ${line.installment.number}/${line.installment.total}` : description;
    const duplicate = ctx.isCard
      ? existingKeys.has(`${amountCents}|${descriptionKey(label)}`)
      : existingKeys.has(`${line.date}|${amountCents}|${descriptionKey(description)}`) ||
        existingKeys.has(`${line.date}|${amountCents}|${descriptionKey(line.description)}`);

    let flag: ReviewFlag = duplicate ? 'duplicate' : null;
    // Na fatura, valor negativo é pagamento ou estorno: não vira compra.
    if (ctx.isCard && direction === 'in') flag = isCardBillPayment(line.description) ? 'card_payment' : 'card_credit';

    return {
      key: `${index}`,
      date: line.date,
      description,
      original: line.description,
      amountCents,
      direction,
      installment: line.installment,
      method: looksLikePix(line.description) ? 'pix' : 'debit',
      categoryId: fromHistory ?? fromKeywords,
      categorySource: fromHistory ? 'history' : fromKeywords ? 'keyword' : null,
      whose: ctx.defaultWhose,
      include: flag === null,
      flag,
    };
  });

  if (!ctx.isCard) markPixPairs(items);
  return items;
}

/** Pix que entrou e saiu no mesmo valor (ex.: dinheiro que só passou pela conta): os dois vêm desmarcados. */
function markPixPairs(items: ReviewItem[]): void {
  const used = new Set<string>();
  for (const a of items) {
    if (a.method !== 'pix' || a.direction !== 'in' || a.flag || used.has(a.key)) continue;
    const b = items.find(
      (c) =>
        c.method === 'pix' &&
        c.direction === 'out' &&
        !c.flag &&
        !used.has(c.key) &&
        c.amountCents === a.amountCents &&
        dayDiff(c.date, a.date) <= PIX_PAIR_MAX_DAYS,
    );
    if (b) {
      for (const item of [a, b]) {
        used.add(item.key);
        item.flag = 'pix_pair';
        item.include = false;
      }
    }
  }
}

export const FLAG_LABELS: Record<Exclude<ReviewFlag, null>, string> = {
  duplicate: 'Já lançado',
  pix_pair: 'Pix que entrou e saiu no mesmo valor',
  card_payment: 'Pagamento da fatura',
  card_credit: 'Crédito na fatura: lance à mão se precisar',
};
