import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from 'react-native';

import { MinTouch, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ThemedTextProps = TextProps & {
  variant?: 'body' | 'title' | 'subtitle' | 'caption';
  color?: 'text' | 'textSecondary' | 'primary' | 'income' | 'expense' | 'warning' | 'danger';
  /** Algarismos de largura fixa: obrigatório para valores, datas e porcentagens. */
  numeric?: boolean;
};

export function ThemedText({ style, variant = 'body', color = 'text', numeric, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return (
    <Text
      style={[{ color: theme[color] }, textStyles[variant], numeric && textStyles.numeric, style]}
      {...rest}
    />
  );
}

export function ThemedView({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.background }, style]} {...rest} />;
}

/** Mensagem de erro anunciada pelo leitor de tela assim que aparece. */
export function ErrorText({ children }: { children: string }) {
  return (
    <ThemedText color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
      {children}
    </ThemedText>
  );
}

export function Field({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText variant="caption" color="textSecondary" importantForAccessibility="no">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.background, borderColor: error ? theme.danger : theme.borderStrong },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <ThemedText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

type ButtonProps = PressableProps & {
  title: string;
  loading?: boolean;
  /** primary: ação principal da tela. destructive: sair, excluir. link: navegação secundária. */
  variant?: 'primary' | 'destructive' | 'link';
};

export function Button({ title, loading, variant = 'primary', disabled, style, ...rest }: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const a11y = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: title,
    accessibilityState: { disabled: !!isDisabled, busy: !!loading },
  };

  if (variant === 'link') {
    return (
      <Pressable {...a11y} disabled={isDisabled} style={styles.link} {...rest}>
        <ThemedText color="primary">{title}</ThemedText>
      </Pressable>
    );
  }

  const destructive = variant === 'destructive';
  const textColor = destructive ? theme.danger : theme.onPrimary;

  return (
    <Pressable
      {...a11y}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        destructive
          ? { borderWidth: 1, borderColor: theme.borderStrong }
          : { backgroundColor: theme.primary },
        { opacity: isDisabled ? 0.5 : pressed ? 0.8 : 1 },
        typeof style === 'function' ? undefined : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const textStyles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  subtitle: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18 },
  numeric: { fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  input: {
    borderWidth: 1,
    borderRadius: Radius,
    minHeight: MinTouch + 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  button: {
    borderRadius: Radius,
    minHeight: MinTouch + 4,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: MinTouch, paddingHorizontal: Spacing.sm },
});
