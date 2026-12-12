/**
 * Simulação "Morar juntos", recriada da planilha.
 * Todos os valores em centavos (integer); arredondamento só em divisões inteiras.
 */
import { z } from 'zod';

export const AVERAGE_CATEGORY_KEYS = ['groceries', 'dining_out', 'home'] as const;
export type AverageCategoryKey = (typeof AVERAGE_CATEGORY_KEYS)[number];

export const AVERAGE_CATEGORY_LABELS: Record<AverageCategoryKey, string> = {
  groceries: 'Mercado',
  dining_out: 'Comida fora',
  home: 'Casa',
};

/** Quantos meses fechados entram na média de "hoje". */
export const AVERAGE_MONTHS = 3;

const cents = z.number().int().min(0);

export const livingTogetherParamsSchema = z.object({
  /** Dias por semana que já passam juntos hoje (0 a 7). */
  daysTogether: z.number().int().min(0).max(7),
  /** Parcela do financiamento por pessoa. */
  financingCents: cents,
  gasCylinderCents: cents,
  monthsPerCylinder: z.number().int().min(1),
  internetCents: cents,
  waterM3: z.number().int().min(0),
  waterPricePerM3Cents: cents,
  electricityKwh: z.number().int().min(0),
  electricityPricePerKwhCents: cents,
  /** "Pai continua pagando água e luz": zera água e luz. */
  fatherPaysUtilities: z.boolean(),
  /** Valores de "hoje" digitados no lugar da média real. null = usa a média. */
  overrides: z.object({
    groceries: cents.nullable(),
    dining_out: cents.nullable(),
    home: cents.nullable(),
  }),
});

export type LivingTogetherParams = z.infer<typeof livingTogetherParamsSchema>;

/** Valores padrão da planilha. */
export const SPREADSHEET_DEFAULTS: LivingTogetherParams = {
  daysTogether: 2,
  financingCents: 50000,
  gasCylinderCents: 13099,
  monthsPerCylinder: 2,
  internetCents: 10000,
  waterM3: 10,
  waterPricePerM3Cents: 1478,
  electricityKwh: 150,
  electricityPricePerKwhCents: 121,
  fatherPaysUtilities: false,
  overrides: { groceries: null, dining_out: null, home: null },
};

/** Lê o JSON salvo no banco; campos ausentes ou inválidos voltam ao padrão da planilha. */
export function parseParams(raw: unknown): LivingTogetherParams {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const merged = {
    ...SPREADSHEET_DEFAULTS,
    ...obj,
    overrides: {
      ...SPREADSHEET_DEFAULTS.overrides,
      ...(obj.overrides && typeof obj.overrides === 'object' ? obj.overrides : {}),
    },
  };
  const parsed = livingTogetherParamsSchema.safeParse(merged);
  return parsed.success ? parsed.data : SPREADSHEET_DEFAULTS;
}

/** Divisão inteira arredondada (meio para cima), para valores não negativos. */
function divRound(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/**
 * Fator de consumo: hoje cada um come em casa 7 - dias juntos dias da semana;
 * morando juntos, a casa passa a ter 14 "pessoa-dias" por semana.
 * fator = 14 / (7 + dias juntos). Com 2 dias: 1,56x.
 */
export function consumptionFactorLabel(daysTogether: number): string {
  // Só para exibição; os cálculos usam a fração exata 14 / (7 + dias).
  return `${(14 / (7 + daysTogether)).toFixed(2).replace('.', ',')}x`;
}

function applyFactor(valueCents: number, daysTogether: number): number {
  return divRound(valueCents * 14, 7 + daysTogether);
}

export type SimulationRow = {
  key: string;
  label: string;
  /** Hoje, só você. */
  todayCents: number;
  /** Morando juntos, a casa toda. */
  householdCents: number;
  /** Morando juntos, sua parte. */
  shareCents: number;
  note?: string;
};

export type SimulationResult = {
  rows: SimulationRow[];
  todayTotalCents: number;
  togetherTotalCents: number;
  /** Quanto a mais por mês morando juntos (pode ser negativo). */
  differenceCents: number;
  factorLabel: string;
};

export function computeSimulation(
  params: LivingTogetherParams,
  averages: Record<AverageCategoryKey, number>,
): SimulationResult {
  const days = params.daysTogether;
  const rows: SimulationRow[] = [];

  for (const key of AVERAGE_CATEGORY_KEYS) {
    const today = params.overrides[key] ?? averages[key];
    const household = applyFactor(today, days);
    rows.push({
      key,
      label: AVERAGE_CATEGORY_LABELS[key],
      todayCents: today,
      householdCents: household,
      shareCents: divRound(household, 2),
      note: params.overrides[key] === null ? undefined : 'valor digitado',
    });
  }

  const gasToday = divRound(params.gasCylinderCents, params.monthsPerCylinder);
  const gasHousehold = applyFactor(gasToday, days);
  rows.push({
    key: 'gas',
    label: 'Gás',
    todayCents: gasToday,
    householdCents: gasHousehold,
    shareCents: divRound(gasHousehold, 2),
  });

  rows.push({
    key: 'internet',
    label: 'Internet',
    todayCents: 0,
    householdCents: params.internetCents,
    shareCents: divRound(params.internetCents, 2),
  });

  const water = params.fatherPaysUtilities ? 0 : params.waterM3 * params.waterPricePerM3Cents;
  rows.push({
    key: 'water',
    label: 'Água',
    todayCents: 0,
    householdCents: water,
    shareCents: divRound(water, 2),
    note: params.fatherPaysUtilities ? 'pai paga' : undefined,
  });

  const electricity = params.fatherPaysUtilities ? 0 : params.electricityKwh * params.electricityPricePerKwhCents;
  rows.push({
    key: 'electricity',
    label: 'Luz',
    todayCents: 0,
    householdCents: electricity,
    shareCents: divRound(electricity, 2),
    note: params.fatherPaysUtilities ? 'pai paga' : undefined,
  });

  rows.push({
    key: 'financing',
    label: 'Financiamento',
    todayCents: 0,
    householdCents: params.financingCents * 2,
    shareCents: params.financingCents,
  });

  const todayTotalCents = rows.reduce((sum, row) => sum + row.todayCents, 0);
  const togetherTotalCents = rows.reduce((sum, row) => sum + row.shareCents, 0);

  return {
    rows,
    todayTotalCents,
    togetherTotalCents,
    differenceCents: togetherTotalCents - todayTotalCents,
    factorLabel: consumptionFactorLabel(days),
  };
}
