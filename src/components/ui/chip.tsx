import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, space } from '@/theme';

import { Text } from './text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
};

/** Filtro. É o único elemento com cantos totalmente arredondados. */
export function Chip({ label, selected = false, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.idle,
        pressed && !selected && { backgroundColor: colors.sand },
      ]}>
      <Text variant="label" color={selected ? 'paper' : 'ink'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 32,
    paddingHorizontal: space[3],
    borderRadius: radius.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idle: { backgroundColor: colors.surface, borderColor: colors.line },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
});
