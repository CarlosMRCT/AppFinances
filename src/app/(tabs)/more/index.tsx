import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed';
import { MinTouch, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const ITEMS: { href: Href; label: string }[] = [
  { href: '/more/budget', label: 'Orçamento' },
  { href: '/more/savings', label: 'Caixinha' },
  { href: '/more/reconciliation', label: 'Conferência' },
  { href: '/more/simulation', label: 'Simulação' },
  { href: '/more/settings', label: 'Configurações' },
];

/** Lista simples, linhas separadas por divisória. Sem cards e sem ícones decorativos. */
export default function MoreScreen() {
  const theme = useTheme();
  return (
    <ScrollView style={{ backgroundColor: theme.background }}>
      {ITEMS.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="link"
          onPress={() => router.push(item.href)}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: theme.border, backgroundColor: pressed ? theme.surface : theme.background },
          ]}>
          <ThemedText style={styles.label}>{item.label}</ThemedText>
          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} importantForAccessibility="no" />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MinTouch + 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1 },
});
