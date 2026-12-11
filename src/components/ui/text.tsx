import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, type ColorName, type } from '@/theme';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'money';

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: ColorName;
};

/**
 * Texto do app. display e title usam Fraunces (nome do app, título de tela, valor principal);
 * o resto usa IBM Plex Sans. money tem algarismos tabulares.
 */
export function Text({ variant = 'body', color = 'ink', style, ...rest }: TextProps) {
  return <RNText style={[type[variant], { color: colors[color] }, style]} {...rest} />;
}
