/**
 * Cores com significado fixo. Todas as combinações de texto passam WCAG AA (4,5:1)
 * e bordas de controles passam 3:1 sobre `background` e `surface`.
 * - primary: ação e navegação (botões, links, seleção). Não usar como enfeite.
 * - income / expense: só para valores de entrada e gasto.
 * - danger: erros e ações destrutivas.
 * - warning: alerta (ex.: orçamento perto do limite).
 */
export const Colors = {
  light: {
    text: '#11181C',
    textSecondary: '#5F6670',
    background: '#FFFFFF',
    surface: '#F2F3F5',
    border: '#DCDFE4',
    inputBorder: '#858C96',
    primary: '#1A5FD1',
    onPrimary: '#FFFFFF',
    focus: '#1A5FD1',
    income: '#1A7F37',
    expense: '#CF222E',
    danger: '#CF222E',
    warning: '#9A6700',
  },
  dark: {
    text: '#ECEDEE',
    textSecondary: '#9BA1A6',
    background: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    inputBorder: '#6E7681',
    primary: '#4C8DFF',
    onPrimary: '#0D1117',
    focus: '#4C8DFF',
    income: '#3FB950',
    expense: '#F85149',
    danger: '#F85149',
    warning: '#D29922',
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

/** Raio único e pequeno para controles. Nada de cartões arredondados. */
export const Radius = 6;

/** Alvo de toque mínimo (WCAG 2.5.5 / diretrizes iOS e Android). */
export const MinTouch = 44;

/** Largura máxima do conteúdo em telas largas (tablet e desktop). */
export const MaxContentWidth = 720;

/** Largura máxima de formulários (login, cadastro). */
export const MaxFormWidth = 440;
