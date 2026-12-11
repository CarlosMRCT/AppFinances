import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';

import { Button, ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Estados padrão de tela: vazio, carregando e erro.
 * Toda tela que lê dados usa os três; nada de tela em branco ou spinner eterno.
 * Rolável para não cortar texto com fonte do sistema aumentada.
 */
function StateContainer({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.container}>
      {children}
    </ScrollView>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <StateContainer>
      <ThemedText variant="subtitle" accessibilityRole="header" style={styles.text}>
        {title}
      </ThemedText>
      {description ? (
        <ThemedText color="textSecondary" style={styles.text}>
          {description}
        </ThemedText>
      ) : null}
    </StateContainer>
  );
}

export function LoadingState({ label = 'Carregando' }: { label?: string }) {
  const theme = useTheme();
  return (
    <StateContainer>
      <ActivityIndicator color={theme.textSecondary} accessibilityLabel={label} />
    </StateContainer>
  );
}

export function ErrorState({
  message = 'Não foi possível carregar os dados.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <StateContainer>
      <ThemedText color="danger" accessibilityRole="alert" style={styles.text}>
        {message}
      </ThemedText>
      {onRetry ? <Button variant="link" title="Tentar de novo" onPress={onRetry} /> : null}
    </StateContainer>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  text: { textAlign: 'center' },
});
