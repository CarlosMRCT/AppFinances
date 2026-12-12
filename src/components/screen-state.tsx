import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Button, ThemedText } from '@/components/themed';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenStateProps =
  | { kind: 'loading'; message?: string }
  | { kind: 'error'; message: string; onRetry?: () => void }
  | { kind: 'empty'; title: string; message?: string };

/**
 * Estados padrão de tela: carregando, erro (com "Tentar de novo") e vazio.
 * Toda tela que busca dados usa este componente, para os três estados terem a mesma cara.
 * Rola quando o texto cresce (zoom de 200%), em vez de cortar.
 */
export function ScreenState(props: ScreenStateProps) {
  const theme = useTheme();

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}>
      <View style={styles.inner} accessibilityLiveRegion="polite">
        {props.kind === 'loading' ? (
          <>
            <ActivityIndicator color={theme.textSecondary} accessibilityLabel="Carregando" />
            {props.message ? <ThemedText color="textSecondary">{props.message}</ThemedText> : null}
          </>
        ) : null}

        {props.kind === 'error' ? (
          <>
            <ThemedText variant="subtitle">Não foi possível carregar</ThemedText>
            <ThemedText color="textSecondary" style={styles.center}>
              {props.message}
            </ThemedText>
            {props.onRetry ? <Button title="Tentar de novo" onPress={props.onRetry} /> : null}
          </>
        ) : null}

        {props.kind === 'empty' ? (
          <>
            <ThemedText variant="subtitle" style={styles.center}>
              {props.title}
            </ThemedText>
            {props.message ? (
              <ThemedText color="textSecondary" style={styles.center}>
                {props.message}
              </ThemedText>
            ) : null}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.lg },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  center: { textAlign: 'center' },
});
