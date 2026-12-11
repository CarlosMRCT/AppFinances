import { View, type ViewProps } from 'react-native';

import { border, colors, radius, space } from '@/theme';

type CardProps = ViewProps & {
  /** surface: branco com borda de 1px. sand: fundo areia, sem borda. */
  tone?: 'surface' | 'sand';
  /** Sem padding interno, para listas de Row que vão até a borda. */
  flush?: boolean;
};

export function Card({ tone = 'surface', flush = false, style, ...rest }: CardProps) {
  return (
    <View
      style={[
        {
          borderRadius: radius.card,
          padding: flush ? 0 : space[4],
          backgroundColor: tone === 'sand' ? colors.sand : colors.surface,
          borderWidth: tone === 'sand' ? 0 : border.width,
          borderColor: colors.line,
          overflow: 'hidden',
        },
        style,
      ]}
      {...rest}
    />
  );
}
