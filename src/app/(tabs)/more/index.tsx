import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Item = { href: Href; label: string; icon: ComponentProps<typeof Ionicons>['name'] };

const ITEMS: Item[] = [
  { href: '/more/budget', label: 'Orçamento', icon: 'wallet-outline' },
  { href: '/more/savings', label: 'Caixinha', icon: 'cash-outline' },
  { href: '/more/reconciliation', label: 'Conferência', icon: 'checkmark-done-outline' },
  { href: '/more/simulation', label: 'Morar juntos', icon: 'home-outline' },
  { href: '/more/settings', label: 'Configurações', icon: 'settings-outline' },
];

export default function MoreScreen() {
  const theme = useTheme();
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.list}>
      {ITEMS.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          onPress={() => router.push(item.href)}
          style={({ pressed }) => [styles.row, { backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name={item.icon} size={22} color={theme.primary} />
          <ThemedText style={styles.label}>{item.label}</ThemedText>
          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.md, gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, borderRadius: 12 },
  label: { flex: 1 },
});
