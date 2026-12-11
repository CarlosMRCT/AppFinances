import { type TextStyle } from 'react-native';

import { formatBRL } from '@/lib/money';
import type { ColorName } from '@/theme';

import { Text } from './text';

type MoneyProps = {
  /** Valor em centavos (integer). */
  cents: number;
  /** display: valor principal da tela (Fraunces). row: valor em linha de extrato. */
  size?: 'display' | 'row' | 'small';
  /**
   * auto: verde se positivo, terracota se negativo, tinta se zero.
   * expected: ocre (lançamento previsto). neutral: tinta.
   */
  tone?: 'auto' | 'expected' | 'neutral';
  /** Mostra "+" antes de valores positivos (útil em extrato). */
  showPlus?: boolean;
  style?: TextStyle;
};

function toneColor(cents: number, tone: NonNullable<MoneyProps['tone']>): ColorName {
  if (tone === 'expected') return 'ochre';
  if (tone === 'neutral' || cents === 0) return 'ink';
  return cents > 0 ? 'forest' : 'terracotta';
}

/** Formata centavos em pt-BR com algarismos tabulares, alinhado à direita. */
export function Money({ cents, size = 'row', tone = 'auto', showPlus = false, style }: MoneyProps) {
  const label = `${showPlus && cents > 0 ? '+' : ''}${formatBRL(cents)}`;
  return (
    <Text
      variant={size === 'display' ? 'display' : size === 'small' ? 'caption' : 'money'}
      color={toneColor(cents, tone)}
      style={[{ textAlign: 'right', fontVariant: ['tabular-nums'] }, style]}
      numberOfLines={1}>
      {label}
    </Text>
  );
}
