import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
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
        <Pressable accessibilityLabel="Mês anterior" hitSlop={12} onPress={previousMonth}>
          <Ionicons name="chevron-back" size={24} color={theme.primary} />
        </Pressable>
        <ThemedText variant="subtitle" style={styles.monthLabel}>
          {formatMonth(month)}
        </ThemedText>
        <Pressable accessibilityLabel="Próximo mês" hitSlop={12} onPress={nextMonth}>
          <Ionicons name="chevron-forward" size={24} color={theme.primary} />
        </Pressable>
      </View>

      <View style={[styles.segmented, { backgroundColor: theme.surface }]}>
        {options.map((option) => {
          const selected = option.value === view;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setView(option.value)}
              style={[styles.segment, selected && { backgroundColor: theme.primary }]}>
              <ThemedText
                numberOfLines={1}
                style={{ color: selected ? theme.onPrimary : theme.text, fontWeight: selected ? '600' : '400' }}>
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
  monthLabel: { textAlign: 'center', flex: 1 },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
});
