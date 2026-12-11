/**
 * Design tokens do "nosso bolso": caderno de contas da casa.
 * Cor só com significado. Regras completas na seção "Design" do CLAUDE.md.
 */

export const colors = {
  paper: '#F8F7F4', // fundo das telas
  surface: '#FFFFFF', // cards, campos, sheets
  line: '#E5E1D8', // bordas e divisores (1px)
  sand: '#EFECE6', // fundo de agrupamento, trilho de barra, segmented
  ink: '#1C1917', // texto principal, Casal
  inkSoft: '#57534E', // texto secundário
  forest: '#1B4332', // marca, entrada, ok
  terracotta: '#B8522E', // saída, alerta
  ochre: '#9A7218', // previsto, atenção
} as const;

export type ColorName = keyof typeof colors;

/** Cor de cada pessoa da casa. Sempre a mesma, em todas as telas. */
export const personColors = {
  forest: colors.forest, // Cadu
  terracotta: colors.terracotta, // Clara
  ink: colors.ink, // Casal
} as const;

export type PersonColor = keyof typeof personColors;

/** Espaçamento em múltiplos de 4. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const radius = {
  card: 10,
  control: 8, // campos e botões
  chip: 999, // só em chips de filtro
} as const;

/** Nomes registrados no useFonts do layout raiz. */
export const fonts = {
  displayRegular: 'Fraunces_400Regular',
  display: 'Fraunces_600SemiBold',
  body: 'IBMPlexSans_400Regular',
  bodyMedium: 'IBMPlexSans_500Medium',
  bodySemiBold: 'IBMPlexSans_600SemiBold',
} as const;

export const type = {
  /** Valor principal da tela. Fraunces. */
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 44 },
  /** Título de tela e nome do app. Fraunces. */
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 32 },
  /** Títulos de seção dentro da tela. Plex. */
  heading: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20 },
  /** Valores em linha de extrato: Plex com algarismos tabulares. */
  money: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24, fontVariant: ['tabular-nums' as const] },
} as const;

export const border = {
  width: 1,
} as const;
