import { StyleSheet, View } from 'react-native';

import { colors, radius, space, type ColorName } from '@/theme';

import { Text } from './text';

/** Carimbo de status (ex.: "Conferido"): borda de 1px na cor do significado, levemente torto. */
export function Stamp({ label, color = 'forest' }: { label: string; color?: ColorName }) {
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[styles.stamp, { borderColor: colors[color] }]}>
      <Text variant="label" color={color} style={styles.text}>
        {label.toLocaleUpperCase('pt-BR')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    borderWidth: 1.5,
    borderRadius: radius.control - 4,
    paddingHorizontal: space[2],
    paddingVertical: 2,
    transform: [{ rotate: '-4deg' }],
    alignSelf: 'flex-start',
  },
  text: { fontSize: 12, lineHeight: 16, letterSpacing: 1.5 },
});
