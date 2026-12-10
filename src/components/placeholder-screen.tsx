import { StyleSheet } from 'react-native';

import { ThemedText, ThemedView } from '@/components/themed';
import { Spacing } from '@/constants/theme';

/** Tela vazia provisória, até a funcionalidade ser implementada. */
export function PlaceholderScreen({ title, description }: { title: string; description?: string }) {
  return (
    <ThemedView style={styles.container}>
      <ThemedText variant="subtitle">{title}</ThemedText>
      <ThemedText color="textSecondary" style={styles.text}>
        {description ?? 'Em construção.'}
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  text: { textAlign: 'center' },
});
