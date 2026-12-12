import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed';
import { MaxContentWidth, MinTouch, Radius, Spacing } from '@/constants/theme';
import { useFocusRing } from '@/hooks/use-focus-ring';
import { useTheme } from '@/hooks/use-theme';
import { formatMonth } from '@/lib/month';
import { usePeriod, type ViewMode } from '@/providers/period-provider';

/** Seletor de mês (‹ Dezembro 2026 ›) e de visão (Eu / parceiro / Casal). */
export function PeriodHeader({ partnerName = 'Parceiro(a)' }: { partnerName?: string }) {
  const theme = useTheme();
  const { month, previousMonth, nextMonth, view, setView } = usePeriod();
  const { width, fontScale } = useWindowDimensions();
  // Tela estreita ou fonte ampliada (zoom 200%): as opções empilham em vez de cortar palavras.
  const stacked = width / fontScale < 320;

  const options: { value: ViewMode; label: string }[] = [
    { value: 'me', label: 'Eu' },
    { value: 'partner', label: partnerName },
    { value: 'couple', label: 'Casal' },
  ];

  const monthLabel = (
    <ThemedText variant="subtitle" numeric style={styles.monthLabel} accessibilityLiveRegion="polite">
      {formatMonth(month)}
    </ThemedText>
  );

  return (
    <View style={[styles.container, { borderBottomColor: theme.border, backgroundColor: theme.background }]}>
      <View style={styles.inner}>
        {stacked ? (
          // Sem espaço para "‹ Dezembro 2026 ›" numa linha: mês em cima, setas embaixo.
          <>
            {monthLabel}
            <View style={styles.monthRow}>
              <IconButton icon="chevron-back" label="Mês anterior" onPress={previousMonth} />
              <IconButton icon="chevron-forward" label="Próximo mês" onPress={nextMonth} />
            </View>
          </>
        ) : (
          <View style={styles.monthRow}>
            <IconButton icon="chevron-back" label="Mês anterior" onPress={previousMonth} />
            {monthLabel}
            <IconButton icon="chevron-forward" label="Próximo mês" onPress={nextMonth} />
          </View>
        )}

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Visão"
          style={[styles.segmented, stacked && styles.segmentedStacked, { borderColor: theme.inputBorder }]}>
          {options.map((option, index) => (
            <Segment
              key={option.value}
              label={option.label}
              selected={option.value === view}
              first={index === 0}
              stacked={stacked}
              onPress={() => setView(option.value)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...focusProps}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }, ringStyle]}>
      <Ionicons name={icon} size={24} color={theme.primary} />
    </Pressable>
  );
}

function Segment({
  label,
  selected,
  first,
  stacked,
  onPress,
}: {
  label: string;
  selected: boolean;
  first: boolean;
  stacked: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      {...focusProps}
      style={[
        styles.segment,
        !first &&
          (stacked
            ? { borderTopWidth: 1, borderTopColor: theme.inputBorder }
            : { borderLeftWidth: 1, borderLeftColor: theme.inputBorder }),
        selected && { backgroundColor: theme.primary },
        ringStyle,
      ]}>
      <ThemedText
        numberOfLines={2}
        style={[styles.segmentLabel, { color: selected ? theme.onPrimary : theme.text }, selected && styles.bold]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthLabel: { textAlign: 'center', flexGrow: 1, flexShrink: 1 },
  iconButton: {
    width: MinTouch,
    height: MinTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius,
  },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: Radius, overflow: 'hidden' },
  segmentedStacked: { flexDirection: 'column' },
  segment: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: MinTouch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  segmentLabel: { textAlign: 'center' },
  bold: { fontWeight: '600' },
});
