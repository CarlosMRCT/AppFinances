import { useState } from 'react';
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
import { useFocusRing } from '@/hooks/use-focus-ring';
import { useTheme } from '@/hooks/use-theme';

type ThemedTextProps = TextProps & {
  variant?: 'body' | 'title' | 'subtitle' | 'caption';
  color?: 'text' | 'textSecondary' | 'primary' | 'income' | 'expense' | 'danger';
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

/** Mensagem de erro anunciada por leitores de tela assim que aparece. */
export function ErrorText({ children }: { children: string }) {
  return (
    <ThemedText color="danger" role="alert" accessibilityLiveRegion="polite">
      {children}
    </ThemedText>
  );
}

type FieldProps = TextInputProps & { label: string; error?: string; numeric?: boolean };

export function Field({ label, error, numeric, style, onFocus, onBlur, ...rest }: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.danger : focused ? theme.focus : theme.inputBorder;

  return (
    <View style={styles.field}>
      <ThemedText variant="caption" color="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          // Borda de 2 px no foco/erro, compensando o padding para o texto não pular.
          focused || error ? styles.inputEmphasis : null,
          { color: theme.text, backgroundColor: theme.background, borderColor },
          numeric && textStyles.numeric,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <ThemedText variant="caption" color="danger" role="alert">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

type ButtonProps = Omit<PressableProps, 'style'> & {
  title: string;
  loading?: boolean;
  /** primary: ação principal. secondary: ação de menor peso. danger: destrutiva (sair, excluir). link: navegação em texto. */
  variant?: 'primary' | 'secondary' | 'danger' | 'link';
};

export function Button({ title, loading, variant = 'primary', disabled, onFocus, onBlur, ...rest }: ButtonProps) {
  const theme = useTheme();
  const { focusProps, ringStyle } = useFocusRing();
  const isDisabled = disabled || loading;

  const handlers = {
    onFocus: (e: Parameters<NonNullable<PressableProps['onFocus']>>[0]) => {
      focusProps.onFocus(e);
      onFocus?.(e);
    },
    onBlur: (e: Parameters<NonNullable<PressableProps['onBlur']>>[0]) => {
      focusProps.onBlur();
      onBlur?.(e);
    },
  };

  if (variant === 'link') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!isDisabled }}
        disabled={isDisabled}
        style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }, ringStyle]}
        {...rest}
        {...handlers}>
        <ThemedText color="primary">{title}</ThemedText>
      </Pressable>
    );
  }

  const filled = variant === 'primary';
  const foreground = filled ? theme.onPrimary : variant === 'danger' ? theme.danger : theme.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        filled
          ? { backgroundColor: theme.primary }
          : { borderWidth: 1, borderColor: theme.inputBorder, backgroundColor: pressed ? theme.surface : undefined },
        { opacity: isDisabled ? 0.5 : pressed && filled ? 0.85 : 1 },
        ringStyle,
      ]}
      {...rest}
      {...handlers}>
      {loading ? (
        <ActivityIndicator color={foreground} accessibilityLabel="Carregando" />
      ) : (
        <Text style={[styles.buttonText, { color: foreground }]}>{title}</Text>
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
    minHeight: MinTouch + 4,
    borderWidth: 1,
    borderRadius: Radius,
    paddingHorizontal: Spacing.md - 1,
    paddingVertical: 11,
    fontSize: 16,
  },
  inputEmphasis: { borderWidth: 2, paddingHorizontal: Spacing.md - 2, paddingVertical: 10 },
  button: {
    minHeight: MinTouch + 4,
    borderRadius: Radius,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  link: {
    minHeight: MinTouch,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius,
  },
});
