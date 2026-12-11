import { z } from 'zod';

import { formatBRL } from '@/lib/money';

/**
 * Simulação "Morar juntos", recriada da planilha.
 *
 * Tudo em centavos (integer). O fator de consumo é a fração 14 / (7 + dias juntos):
 * hoje cada um come em casa 7 dias e divide com o outro os dias juntos; morando junto,
 * a casa consome 14 "dias-pessoa" por semana. Com 2 dias juntos: 14 / 9 = 1,56x.
 *
 * O "hoje" de Mercado, Comida fora e Casa vem da RPC living_together_baseline (média real
 * dos últimos 3 meses), a não ser que a pessoa sobrescreva o valor.
 */

export const SIMULATION_NAME = 'Morar juntos';

export const DEFAULT_NOTE =
  'Mercado, gás e limpeza são divididos 50/50. Quem pagar uma compra maior lança como Casal e entra no acerto do mês.';

/** Linhas cujo "hoje" vem da média real dos lançamentos. */
export type BaselineKey = 'groceries' | 'eating_out' | 'home';
export const BASELINE_KEYS: BaselineKey[] = ['groceries', 'eating_out', 'home'];

export const BASELINE_LABELS: Record<BaselineKey, string> = {
  groceries: 'Mercado',
  eating_out: 'Comida fora',
  home: 'Casa',
};

/** Categorias usadas quando a casa ainda não escolheu (nomes do seed padrão). */
export const DEFAULT_CATEGORY_NAMES: Record<BaselineKey, string[]> = {
  groceries: ['Mercado'],
  eating_out: ['Alimentação', 'Besteira-comida'],
  home: ['Casa'],
};

export const LIMITS = {
  days: { min: 0, max: 7 },
  financing: { min: 0, max: 300_000, step: 5_000 },
  monthsPerBottle: { min: 1, max: 24 },
} as const;

const cents = (max = 100_000_000) => z.number().int().min(0).max(max);

/** Premissas da planilha. Valores padrão = "Voltar ao padrão da planilha". */
const premisesSchema = z.object({
  daysTogether: z.number().int().min(LIMITS.days.min).max(LIMITS.days.max).catch(2),
  financingCents: cents(LIMITS.financing.max).catch(50_000),
  gasBottleCents: cents().catch(10_699),
  monthsPerBottle: z.number().int().min(LIMITS.monthsPerBottle.min).max(LIMITS.monthsPerBottle.max).catch(2),
  internetCents: cents().catch(10_000),
  /** m³ por mês em centésimos: 800 = 8 m³. */
  waterM3Hundredths: z.number().int().min(0).max(1_000_000).catch(800),
  /** R$ por m³, em centavos. */
  waterPriceCents: cents().catch(1_470),
  powerKwh: z.number().int().min(0).max(100_000).catch(150),
  /** R$ por kWh, em centavos. */
  powerPriceCents: cents().catch(121),
  dadPaysUtilities: z.boolean().catch(false),
  /** Valor digitado no lugar da média real. null = usa a média. */
  overrides: z
    .object({
      groceries: cents().nullable().catch(null),
      eating_out: cents().nullable().catch(null),
      home: cents().nullable().catch(null),
    })
    .catch({ groceries: null, eating_out: null, home: null }),
});

const paramsSchema = premisesSchema.extend({
  /** Categorias de cada linha. null = padrão pelos nomes do seed. */
  categoryIds: z
    .object({
      groceries: z.array(z.string()).nullable().catch(null),
      eating_out: z.array(z.string()).nullable().catch(null),
      home: z.array(z.string()).nullable().catch(null),
    })
    .catch({ groceries: null, eating_out: null, home: null }),
  note: z.string().max(1000).catch(DEFAULT_NOTE),
});

export type SimulationParams = z.infer<typeof paramsSchema>;

/** Lê o jsonb salvo. Campo ausente ou inválido volta ao padrão da planilha, sem quebrar a tela. */
export function parseParams(raw: unknown): SimulationParams {
  return paramsSchema.parse(raw && typeof raw === 'object' ? raw : {});
}

export const DEFAULT_PARAMS: SimulationParams = parseParams({});

/** Premissas e valores sobrescritos voltam ao padrão; nota do casal e categorias ficam. */
export function resetPremises(params: SimulationParams): SimulationParams {
  return { ...DEFAULT_PARAMS, categoryIds: params.categoryIds, note: params.note };
}

// ---------------------------------------------------------------------------
// Cálculo
// ---------------------------------------------------------------------------

/** Divisão de inteiros com arredondamento comercial (meio para cima). Só valores >= 0. */
function divRound(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/** Aplica o fator 14 / (7 + dias) a um valor em centavos. */
export function applyFactor(valueCents: number, daysTogether: number): number {
  return divRound(valueCents * 14, 7 + daysTogether);
}

/** 2 -> "1,56x consumo" */
export function formatFactor(daysTogether: number): string {
  const hundredths = divRound(1400, 7 + daysTogether);
  return `${Math.floor(hundredths / 100)},${String(hundredths % 100).padStart(2, '0')}x consumo`;
}

/** 800 -> "8"; 750 -> "7,5"; 725 -> "7,25" */
export function formatHundredths(value: number): string {
  const int = Math.floor(value / 100);
  const dec = value % 100;
  if (dec === 0) return String(int);
  return `${int},${String(dec).padStart(2, '0').replace(/0$/, '')}`;
}

/** "8" -> 800; "7,5" -> 750; "7.25" -> 725. Até 2 casas. null se inválido. */
export function parseHundredths(text: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export type SimulationRowKey = BaselineKey | 'gas' | 'internet' | 'water' | 'power' | 'financing';

export type SimulationRow = {
  key: SimulationRowKey;
  label: string;
  /** Como o valor foi calculado, em uma linha. */
  detail: string;
  /** Só você, hoje. null = não paga hoje. */
  todayCents: number | null;
  /** Casa toda, morando juntos. */
  houseCents: number;
  /** Sua parte (50%). */
  shareCents: number;
  /** Linha de Mercado/Comida fora/Casa com valor digitado no lugar da média. */
  overridden: boolean;
};

export type SimulationResult = {
  rows: SimulationRow[];
  todayTotalCents: number;
  houseTotalCents: number;
  shareTotalCents: number;
  /** Morando juntos (sua parte) - hoje. Positivo = vai custar mais. */
  differenceCents: number;
  factorLabel: string;
};

/** Metade, arredondando o centavo ímpar para cima (melhor sobrar do que faltar na previsão). */
function half(valueCents: number): number {
  return Math.ceil(valueCents / 2);
}

export function computeSimulation(
  params: SimulationParams,
  baseline: Record<BaselineKey, number>,
): SimulationResult {
  const days = params.daysTogether;
  const factorLabel = formatFactor(days);
  const factorShort = factorLabel.replace('x consumo', '');
  const rows: SimulationRow[] = [];

  const today = (key: BaselineKey) => params.overrides[key] ?? baseline[key];

  for (const key of ['groceries', 'eating_out'] as const) {
    const value = today(key);
    const house = applyFactor(value, days);
    rows.push({
      key,
      label: BASELINE_LABELS[key],
      detail: `${params.overrides[key] !== null ? 'Valor ajustado' : 'Média de 3 meses'} x ${factorShort}`,
      todayCents: value,
      houseCents: house,
      shareCents: half(house),
      overridden: params.overrides[key] !== null,
    });
  }

  const home = today('home');
  rows.push({
    key: 'home',
    label: BASELINE_LABELS.home,
    detail: params.overrides.home !== null ? 'Valor ajustado' : 'Média de 3 meses',
    todayCents: home,
    houseCents: home,
    shareCents: half(home),
    overridden: params.overrides.home !== null,
  });

  const gas = divRound(params.gasBottleCents, params.monthsPerBottle);
  const gasHouse = applyFactor(gas, days);
  rows.push({
    key: 'gas',
    label: 'Gás',
    detail: `1 botijão a cada ${params.monthsPerBottle} ${params.monthsPerBottle === 1 ? 'mês' : 'meses'} x ${factorShort}`,
    todayCents: gas,
    houseCents: gasHouse,
    shareCents: half(gasHouse),
    overridden: false,
  });

  rows.push({
    key: 'internet',
    label: 'Internet',
    detail: 'Só morando juntos',
    todayCents: null,
    houseCents: params.internetCents,
    shareCents: half(params.internetCents),
    overridden: false,
  });

  const water = params.dadPaysUtilities ? 0 : divRound(params.waterM3Hundredths * params.waterPriceCents, 100);
  rows.push({
    key: 'water',
    label: 'Água',
    detail: params.dadPaysUtilities
      ? 'Pai continua pagando'
      : `${formatHundredths(params.waterM3Hundredths)} m³ x ${formatBRL(params.waterPriceCents)}`,
    todayCents: null,
    houseCents: water,
    shareCents: half(water),
    overridden: false,
  });

  const power = params.dadPaysUtilities ? 0 : params.powerKwh * params.powerPriceCents;
  rows.push({
    key: 'power',
    label: 'Luz',
    detail: params.dadPaysUtilities
      ? 'Pai continua pagando'
      : `${params.powerKwh} kWh x ${formatBRL(params.powerPriceCents)}`,
    todayCents: null,
    houseCents: power,
    shareCents: half(power),
    overridden: false,
  });

  rows.push({
    key: 'financing',
    label: 'Financiamento',
    detail: `${formatBRL(params.financingCents)} por pessoa x 2`,
    todayCents: null,
    houseCents: params.financingCents * 2,
    shareCents: params.financingCents,
    overridden: false,
  });

  const sum = (pick: (row: SimulationRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const todayTotalCents = sum((r) => r.todayCents ?? 0);
  const shareTotalCents = sum((r) => r.shareCents);

  return {
    rows,
    todayTotalCents,
    houseTotalCents: sum((r) => r.houseCents),
    shareTotalCents,
    differenceCents: shareTotalCents - todayTotalCents,
    factorLabel,
  };
}

