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

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ThemedTextProps = TextProps & {
  variant?: 'body' | 'title' | 'subtitle' | 'caption' | 'display';
  color?: 'text' | 'textSecondary' | 'primary' | 'income' | 'expense';
};

export function ThemedText({ style, variant = 'body', color = 'text', ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return <Text style={[{ color: theme[color] }, textStyles[variant], style]} {...rest} />;
}

export function ThemedView({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.background }, style]} {...rest} />;
}

export function Field({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText variant="caption" color="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.surface, borderColor: error ? theme.expense : theme.border },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <ThemedText variant="caption" color="expense">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

type ButtonProps = PressableProps & {
  title: string;
  loading?: boolean;
  variant?: 'primary' | 'link';
};

export function Button({ title, loading, variant = 'primary', disabled, style, ...rest }: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  if (variant === 'link') {
    return (
      <Pressable accessibilityRole="button" disabled={isDisabled} hitSlop={8} style={styles.link} {...rest}>
        <ThemedText color="primary">{title}</ThemedText>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.primary, opacity: isDisabled ? 0.5 : pressed ? 0.8 : 1 },
        typeof style === 'function' ? undefined : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={theme.onPrimary} />
      ) : (
        <Text style={[styles.buttonText, { color: theme.onPrimary }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const textStyles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22 },
  title: { fontSize: 28, lineHeight: 34, fontFamily: Fonts.display },
  subtitle: { fontSize: 20, lineHeight: 26, fontFamily: Fonts.display },
  display: { fontSize: 34, lineHeight: 40, fontFamily: Fonts.display },
  caption: { fontSize: 13, lineHeight: 18 },
});

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  link: { alignItems: 'center', paddingVertical: Spacing.sm },
});
