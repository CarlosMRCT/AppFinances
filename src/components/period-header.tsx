import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed';
import { MinTouch, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMonth } from '@/lib/month';
import { usePeriod, type ViewMode } from '@/providers/period-provider';

/** Seletor de mês (‹ Dezembro 2026 ›) e de visão (Eu / parceiro / Casal). */
export function PeriodHeader({ partnerName = 'Parceiro(a)' }: { partnerName?: string }) {
  const theme = useTheme();
  const { month, previousMonth, nextMonth, view, setView } = usePeriod();

  const options: { value: ViewMode; label: string }[] = [
    { value: 'me', label: 'Eu' },
    { value: 'partner', label: partnerName },
    { value: 'couple', label: 'Casal' },
  ];

  return (
    <View style={[styles.container, { borderBottomColor: theme.border }]}>
      <View style={styles.monthRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={previousMonth} style={styles.arrow}>
          <Ionicons name="chevron-back" size={24} color={theme.primary} />
        </Pressable>
        <ThemedText variant="subtitle" numeric accessibilityRole="header" style={styles.monthLabel}>
          {formatMonth(month)}
        </ThemedText>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={nextMonth} style={styles.arrow}>
          <Ionicons name="chevron-forward" size={24} color={theme.primary} />
        </Pressable>
      </View>

      <View accessibilityRole="tablist" style={[styles.segmented, { borderColor: theme.borderStrong }]}>
        {options.map((option, index) => {
          const selected = option.value === view;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setView(option.value)}
              style={[
                styles.segment,
                index > 0 && { borderLeftWidth: 1, borderLeftColor: theme.borderStrong },
                selected && { backgroundColor: theme.primary },
              ]}>
              <ThemedText
                numberOfLines={2}
                style={[styles.segmentLabel, { color: selected ? theme.onPrimary : theme.text }, selected && styles.selected]}>
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { minWidth: MinTouch, minHeight: MinTouch, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { textAlign: 'center', flex: 1 },
  segmented: { flexDirection: 'row', borderRadius: Radius, borderWidth: 1, overflow: 'hidden' },
  segment: {
    flex: 1,
    minHeight: MinTouch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  segmentLabel: { textAlign: 'center' },
  selected: { fontWeight: '600' },
});
