import { Pressable, StyleSheet, View, useColorScheme } from 'react-native';

import { ThemedText } from '@/components/themed';
import { MemberColors, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Enums } from '@/types/database';

type ProfileColor = Enums<'profile_color'>;

const OPTIONS = Object.keys(MemberColors) as ProfileColor[];

type Props = {
  value: ProfileColor | null;
  onChange: (color: ProfileColor) => void;
  error?: string;
};

export function MemberColorPicker({ value, onChange, error }: Props) {
  const theme = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  return (
    <View style={styles.field}>
      <ThemedText variant="caption" color="textSecondary">
        Sua cor
      </ThemedText>
      <View style={styles.row} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => {
          const selected = value === option;
          const swatch = MemberColors[option][scheme];
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={MemberColors[option].label}
              onPress={() => onChange(option)}
              style={[
                styles.option,
                {
                  backgroundColor: theme.surface,
                  borderColor: selected ? swatch : theme.border,
                  borderWidth: selected ? 2 : 1,
                },
              ]}>
              <View style={[styles.swatch, { backgroundColor: swatch }]} />
              <ThemedText>{MemberColors[option].label}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      <ThemedText variant="caption" color={error ? 'expense' : 'textSecondary'}>
        {error ?? 'Identifica os seus lançamentos na visão do casal.'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  row: { flexDirection: 'row', gap: Spacing.sm },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  swatch: { width: 20, height: 20, borderRadius: 10 },
});
