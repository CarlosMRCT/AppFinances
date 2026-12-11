export const Colors = {
  light: {
    text: '#11181C',
    textSecondary: '#5F6670',
    background: '#FFFFFF',
    surface: '#F2F3F5',
    border: '#DCDFE4',
    primary: '#1F6FEB',
    onPrimary: '#FFFFFF',
    income: '#1A7F37',
    expense: '#CF222E',
    warning: '#9A6700',
  },
  dark: {
    text: '#ECEDEE',
    textSecondary: '#9BA1A6',
    background: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    primary: '#4C8DFF',
    onPrimary: '#FFFFFF',
    income: '#3FB950',
    expense: '#F85149',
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

/** Cor de cada membro da casa (profiles.color). */
export const MemberColors = {
  terracotta: { label: 'Terracota', light: '#C0603F', dark: '#E07A57' },
  forest: { label: 'Floresta', light: '#2F6B4F', dark: '#5FA383' },
} as const;
