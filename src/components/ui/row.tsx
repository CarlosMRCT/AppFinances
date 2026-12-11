import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { Text } from './text';

type RowProps = {
  title: string;
  subtitle?: string;
  /** Avatar, ícone ou nada. */
  leading?: ReactNode;
  /** Valor (Money) ou texto curto, alinhado à direita. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Ação secundária (ex.: excluir), sem botão visível. */
  onLongPress?: () => void;
  /** Esconde o divisor (última linha do bloco). */
  last?: boolean;
  accessibilityLabel?: string;
};

/** Linha de extrato: descrição à esquerda, valor à direita, divisor de 1px. */
export function Row({ title, subtitle, leading, trailing, onPress, onLongPress, last, accessibilityLabel }: RowProps) {
  const content = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.texts}>
        <Text numberOfLines={1}>{title}</Text>
        {subtitle ? (
          <Text variant="caption" color="inkSoft" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </>
  );

  const rowStyle = [styles.row, !last && styles.divider];

  if (!onPress && !onLongPress) {
    return <View style={rowStyle}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: colors.sand }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 56,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  leading: { width: 32, alignItems: 'flex-start' },
  texts: { flex: 1, minWidth: 0 },
  trailing: { alignItems: 'flex-end', flexShrink: 0, flexDirection: 'row', gap: space[2] },
});
