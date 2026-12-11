/**
 * Leitura de extratos: texto colado (app do Nubank ou do Itaú), CSV e OFX do Nubank.
 *
 * Formatos do Nubank (app > Extrato/Fatura > Exportar, chegam por e-mail):
 * - Conta, CSV:   Data,Valor,Identificador,Descrição
 *                 05/12/2026,-50.00,6750...,Transferência enviada pelo Pix - Fulano
 *                 Data DD/MM/AAAA, valor com ponto decimal e sinal (negativo = saiu).
 * - Fatura, CSV:  date,title,amount
 *                 2026-12-02,Shein - Parcela 2/4,61.17
 *                 Data AAAA-MM-DD; compra POSITIVA, pagamento e estorno negativos.
 * - OFX (conta e fatura): SGML do OFX 1.x, blocos <STMTTRN> com DTPOSTED
 *   (AAAAMMDD...), TRNAMT (negativo = saiu) e MEMO. Fatura usa <CCSTMTRS>.
 * O arquivo pode vir em UTF-8 ou windows-1252 (ver readStatementFile).
 *
 * Todas as linhas saem no ponto de vista da conta: amountCents negativo = saiu.
 * Dinheiro sempre em centavos inteiros.
 */

import { addDays, todaySaoPaulo } from '@/lib/month';
import { parseBRL } from '@/lib/money';

import { normalizeText } from './text';

export type ImportSource = 'nubank_account_csv' | 'nubank_card_csv' | 'ofx' | 'text' | 'csv';

export type Installment = { number: number; total: number };

export type ParsedLine = {
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** Centavos, negativo = saiu da conta (ou compra no cartão). */
  amountCents: number;
  /** "Parcela 2/4" da fatura. */
  installment: Installment | null;
};

export type ParseResult = {
  source: ImportSource;
  /** Fatura do cartão (CSV de fatura ou OFX de cartão). */
  isCard: boolean;
  lines: ParsedLine[];
  /** Linhas que pareciam lançamento mas não deu para ler. */
  skipped: number;
};

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const MONTHS_PT: Record<string, number> = {
  jan: 1,
  fev: 2,
  mar: 3,
  abr: 4,
  mai: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  set: 9,
  out: 10,
  nov: 11,
  dez: 12,
};

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** Ano para datas sem ano (05/12): o atual, ou o anterior se a data cairia no futuro. */
function inferYear(month: number, day: number, today: string): number {
  const year = Number(today.slice(0, 4));
  const candidate = isoDate(year, month, day);
  return candidate && candidate > addDays(today, 7) ? year - 1 : year;
}

/** Valor em formato de máquina ("-50.00", "61.17", "1500") ou pt-BR ("1.234,56"). */
export function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '').replace(/R\$/gi, '');
  if (s === '') return null;
  const machine = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (machine) {
    const cents = Number(machine[2]) * 100 + Number((machine[3] ?? '').padEnd(2, '0'));
    if (!Number.isSafeInteger(cents)) return null;
    return machine[1] === '-' ? -cents : cents;
  }
  return parseBRL(s.startsWith('+') ? s.slice(1) : s);
}

/**
 * "Shein - Parcela 2/4" -> { base: "Shein", 2 de 4 }.
 * Com loose (fatura), também "Shein 2/4" e "Shein (2/4)". No extrato da conta não:
 * o Itaú põe a data no fim ("PIX TRANSF FULANO 05/12"), que pareceria parcela.
 */
export function splitInstallment(description: string, loose = false): { base: string; installment: Installment | null } {
  const text = description.trim();
  const match =
    /^(.*?)[\s\-–·]*parcela\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/i.exec(text) ??
    (loose ? (/^(.*?)\s*\((\d{1,2})\/(\d{1,2})\)\s*$/.exec(text) ?? /^(.*?)\s+(\d{1,2})\/(\d{1,2})$/.exec(text)) : null);
  if (match) {
    const base = (match[1] ?? '').replace(/[\s\-–·]+$/, '').trim();
    const number = Number(match[2]);
    const total = Number(match[3]);
    if (base !== '' && total >= 2 && total <= 72 && number >= 1 && number <= total) {
      return { base, installment: { number, total } };
    }
  }
  return { base: text, installment: null };
}

function cleanDescription(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 200);
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Separa um CSV respeitando aspas. Detecta vírgula ou ponto e vírgula pelo cabeçalho. */
export function parseCsv(text: string): string[][] {
  const content = text.replace(/^\uFEFF/, '');
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (quoted) {
      if (char === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

function parseCsvDate(raw: string, today: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const y = m[3] ?? '';
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    return isoDate(year, Number(m[2]), Number(m[1]));
  }
  m = /^(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (m) return isoDate(inferYear(Number(m[2]), Number(m[1]), today), Number(m[2]), Number(m[1]));
  return null;
}

function findColumn(header: string[], names: string[]): number {
  return header.findIndex((h) => names.includes(normalizeText(h)));
}

function parseCsvStatement(text: string, today: string): ParseResult | null {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) return null;

  const dateCol = findColumn(header, ['data', 'date', 'data lancamento', 'data da compra', 'data de lancamento']);
  const amountCol = findColumn(header, ['valor', 'amount', 'valor (r$)', 'valor r$']);
  const descCol = findColumn(header, ['descricao', 'title', 'historico', 'estabelecimento', 'lancamento', 'memo']);
  if (dateCol < 0 || amountCol < 0 || descCol < 0) return null;

  const normalizedHeader = header.map(normalizeText);
  const isNubankCard = normalizedHeader.includes('title') && normalizedHeader.includes('amount');
  const isNubankAccount = normalizedHeader.includes('identificador');

  const lines: ParsedLine[] = [];
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const date = parseCsvDate(row[dateCol] ?? '', today);
    const amount = parseAmount(row[amountCol] ?? '');
    const rawDescription = cleanDescription(row[descCol] ?? '');
    if (!date || amount === null || amount === 0 || rawDescription === '') {
      skipped++;
      continue;
    }
    const { base, installment } = isNubankCard
      ? splitInstallment(rawDescription, true)
      : { base: rawDescription, installment: null };
    // Fatura: compra vem positiva. Vira negativa (saída), como no extrato.
    lines.push({ date, description: base, amountCents: isNubankCard ? -amount : amount, installment });
  }

  return {
    source: isNubankCard ? 'nubank_card_csv' : isNubankAccount ? 'nubank_account_csv' : 'csv',
    isCard: isNubankCard,
    lines,
    skipped,
  };
}

// ---------------------------------------------------------------------------
// OFX
// ---------------------------------------------------------------------------

function ofxTag(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block);
  return match ? (match[1] ?? '').trim() : null;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function parseOfx(text: string): ParseResult {
  const isCard = /<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(text);
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const lines: ParsedLine[] = [];
  let skipped = 0;

  for (const raw of blocks) {
    const block = raw.split(/<\/STMTTRN>/i)[0] ?? '';
    const posted = ofxTag(block, 'DTPOSTED') ?? '';
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(posted);
    const date = m ? isoDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
    const amount = parseAmount(ofxTag(block, 'TRNAMT') ?? '');
    const memo = ofxTag(block, 'MEMO') || ofxTag(block, 'NAME') || '';
    const rawDescription = cleanDescription(decodeEntities(memo));
    if (!date || amount === null || amount === 0 || rawDescription === '') {
      skipped++;
      continue;
    }
    const { base, installment } = isCard
      ? splitInstallment(rawDescription, true)
      : { base: rawDescription, installment: null };
    lines.push({ date, description: base, amountCents: amount, installment });
  }

  return { source: 'ofx', isCard, lines, skipped };
}

// ---------------------------------------------------------------------------
// Texto colado
// ---------------------------------------------------------------------------

/** Valor em reais no texto: "R$ 1.234,56", "-50,00", "- R$ 12,00", "12,00 D". */
const MONEY_RE = /([+\-−–]\s*)?(R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(\s*[+\-−–](?!\d)|\s+[DC]\b)?/g;

/** Data no começo da linha: 05/12, 05/12/2026, 05/12/26, "05 DEZ", "5 de dezembro", Hoje, Ontem. */
const DATE_RE =
  /^\s*(?:(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?|(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+(?:de\s+)?(\d{4}))?|(hoje|ontem))\b/i;

const IN_WORDS = [
  'recebid',
  'recebimento',
  'deposito',
  'salario',
  'estorno',
  'reembolso',
  'rendimento',
  'credito em conta',
  'resgate',
  'rend pago',
  'juros recebidos',
];
const OUT_WORDS = ['enviad', 'pagamento', 'compra', 'debito', 'saque', 'tarifa', 'boleto', 'aplicacao'];
/** Linhas de saldo e totais do extrato do banco: não são lançamentos. */
const SKIP_WORDS = ['saldo', 'total de', 'limite disponivel'];

function parseLineDate(match: RegExpExecArray, today: string): string | null {
  if (match[7]) return match[7].toLowerCase() === 'hoje' ? today : addDays(today, -1);
  if (match[1]) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const y = match[3];
    const year = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : inferYear(month, day, today);
    return isoDate(year, month, day);
  }
  const day = Number(match[4]);
  const month = MONTHS_PT[(match[5] ?? '').toLowerCase().slice(0, 3)];
  if (!month) return null;
  const year = match[6] ? Number(match[6]) : inferYear(month, day, today);
  return isoDate(year, month, day);
}

function directionFromWords(text: string): 1 | -1 | 0 {
  const n = normalizeText(text);
  if (OUT_WORDS.some((w) => n.includes(w))) return -1;
  if (IN_WORDS.some((w) => n.includes(w))) return 1;
  return 0;
}

/**
 * Texto copiado do app do banco. Aceita uma linha por lançamento
 * ("05/12 Zaffari -187,45") e blocos em várias linhas, como o app do Nubank
 * mostra (data sozinha, descrição, valor).
 */
function parseText(text: string, today: string): ParseResult {
  const lines: ParsedLine[] = [];
  let skipped = 0;
  let currentDate: string | null = null;
  let pending: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.replace(/\t/g, ' ').trim();
    if (line === '') continue;

    const dateMatch = DATE_RE.exec(line);
    if (dateMatch) {
      const date = parseLineDate(dateMatch, today);
      if (date) {
        currentDate = date;
        line = line.slice(dateMatch[0].length).trim();
        // Data sozinha na linha (cabeçalho do dia): começa um bloco novo.
        if (line === '') {
          pending = [];
          continue;
        }
      }
    }

    if (SKIP_WORDS.some((w) => normalizeText(line).startsWith(w))) {
      pending = [];
      continue;
    }

    const moneyMatches = [...line.matchAll(MONEY_RE)];
    const first = moneyMatches[0];
    const last = moneyMatches[moneyMatches.length - 1];
    if (!first || !last) {
      // Só texto: descrição de um bloco em várias linhas. Ignora horários (14:32).
      if (!/^\d{1,2}:\d{2}$/.test(line)) pending.push(line);
      continue;
    }

    // Último valor da linha (o Itaú às vezes põe o saldo depois; linhas de saldo já foram puladas).
    const money = first.index === 0 && moneyMatches.length > 1 ? first : last;
    const value = parseBRL(money[3] ?? '');
    // Itaú repete a data no fim da descrição ("PIX TRANSF FULANO 05/12").
    const inline = cleanDescription(
      line
        .slice(0, money.index)
        .replace(/[\s\-–·|]+$/, '')
        .replace(/\s+\d{2}\/\d{2}$/, ''),
    );
    const description = cleanDescription([...pending, inline].filter(Boolean).join(' '));
    pending = [];

    if (!currentDate || value === null || value === 0 || description === '') {
      skipped++;
      continue;
    }

    const prefix = (money[1] ?? '').trim();
    const suffix = (money[4] ?? '').trim().toUpperCase();
    let sign: 1 | -1;
    if (/[-−–]/.test(prefix) || /[-−–]/.test(suffix) || suffix === 'D') sign = -1;
    else if (prefix === '+' || suffix === '+' || suffix === 'C') sign = 1;
    else sign = directionFromWords(description) || -1;

    const { base, installment } = splitInstallment(description);
    lines.push({ date: currentDate, description: base, amountCents: sign * value, installment });
  }

  return { source: 'text', isCard: false, lines, skipped };
}

// ---------------------------------------------------------------------------
// Entrada única
// ---------------------------------------------------------------------------

/** Lê o conteúdo e escolhe o formato: OFX, CSV com cabeçalho conhecido ou texto livre. */
export function parseStatement(content: string, today: string = todaySaoPaulo()): ParseResult {
  if (/<OFX>|<STMTTRN>/i.test(content)) return parseOfx(content);
  const csv = parseCsvStatement(content, today);
  if (csv && csv.lines.length > 0) return csv;
  return parseText(content, today);
}

/**
 * Lê o arquivo do banco. Tenta UTF-8; se tiver byte inválido, lê como
 * windows-1252 (alguns exports do Nubank e OFX antigos vêm assim).
 */
export async function readStatementFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** Pagamento da fatura dentro da própria fatura ("Pagamento recebido"). */
export function isCardBillPayment(description: string): boolean {
  const n = normalizeText(description);
  return n.startsWith('pagamento recebido') || n.startsWith('pagamento da fatura') || n === 'pagamento';
}

/** Pix na descrição do extrato. */
export function looksLikePix(description: string): boolean {
  return /\bpix\b/.test(normalizeText(description));
}

/**
 * Linhas fictícias para "Testar com exemplo": formato do CSV da conta do
 * Nubank, com datas no mês atual. Tem um Pix que entra e sai no mesmo valor.
 */
export function sampleStatement(today: string = todaySaoPaulo()): string {
  const [year, month] = [today.slice(0, 4), today.slice(5, 7)];
  const lastDay = Math.max(4, Number(today.slice(8, 10)));
  const date = (d: number) => `${String(Math.min(d, lastDay)).padStart(2, '0')}/${month}/${year}`;
  return [
    'Data,Valor,Identificador,Descrição',
    `${date(1)},-187.45,exemplo-1,Compra no débito - Zaffari Ipiranga`,
    `${date(2)},50.00,exemplo-2,Transferência recebida pelo Pix - Fulano de Tal - •••.123.456-•• - BANCO EXEMPLO`,
    `${date(2)},-50.00,exemplo-3,Transferência enviada pelo Pix - Fulano de Tal - •••.123.456-•• - BANCO EXEMPLO`,
    `${date(3)},-23.90,exemplo-4,Compra no débito - Uber *Trip`,
  ].join('\n');
}
