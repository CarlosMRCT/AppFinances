/**
 * Paleta do app: fundo areia, verde floresta como cor principal.
 * `track` é o trilho areia de sliders e barras.
 */
export const Colors = {
  light: {
    text: '#1F2A22',
    textSecondary: '#6B6456',
    background: '#F6F1E7',
    surface: '#EDE4D3',
    border: '#D9CCB4',
    track: '#E3D5BC',
    primary: '#2F5D3A',
    onPrimary: '#FFFFFF',
    income: '#2F7A45',
    expense: '#B5452F',
    warning: '#A86B12',
  },
  dark: {
    text: '#EDE6D8',
    textSecondary: '#A89F8E',
    background: '#141A16',
    surface: '#1E2620',
    border: '#33402F',
    track: '#3A4536',
    primary: '#7FB08A',
    onPrimary: '#10180F',
    income: '#7FC28F',
    expense: '#E07A62',
    warning: '#D9A441',
  },
} as const;

export type ThemeColors = { [K in keyof typeof Colors.light]: string };

/** Nomes das fontes carregadas em app/_layout.tsx. */
export const Fonts = {
  display: 'Fraunces_600SemiBold',
  displayRegular: 'Fraunces_400Regular',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
