/**
 * Cores com significado fixo:
 * - primary: ação principal e seleção. Não usar como enfeite.
 * - income / expense: dinheiro entrando / saindo. Só em valores.
 * - warning: alerta do semáforo de % gasto.
 * - danger: erros e ações destrutivas (separado de expense, que é dado, não alerta).
 * - border: divisórias. borderStrong: contorno de campos (WCAG 1.4.11 pede 3:1).
 * Todos os pares texto/fundo passam WCAG AA (4,5:1) em background e surface.
 */
export const Colors = {
  light: {
    text: '#11181C',
    textSecondary: '#5F6670',
    background: '#FFFFFF',
    surface: '#F2F3F5',
    border: '#DCDFE4',
    borderStrong: '#818B98',
    primary: '#1F6FEB',
    onPrimary: '#FFFFFF',
    income: '#1A7F37',
    expense: '#CF222E',
    warning: '#9A6700',
    danger: '#CF222E',
  },
  dark: {
    text: '#ECEDEE',
    textSecondary: '#9BA1A6',
    background: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    borderStrong: '#6E7681',
    primary: '#4C8DFF',
    // Branco sobre #4C8DFF dá 3,2:1 (reprova AA); texto escuro dá 5,9:1.
    onPrimary: '#0D1117',
    income: '#3FB950',
    expense: '#F85149',
    warning: '#D29922',
    danger: '#F85149',
  },
} as const;

export type ThemeColors = { [K in keyof typeof Colors.light]: string };

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/** Raio único e discreto. Nada de pílulas. */
export const Radius = 6;

/** Alvo de toque mínimo (WCAG 2.5.8 / HIG / Material). */
export const MinTouch = 44;
