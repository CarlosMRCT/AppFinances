import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, space } from '@/theme';

import { Text } from './text';

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  /** primary: verde, ação principal. secondary: com borda. text: só texto. */
  variant?: 'primary' | 'secondary' | 'text';
  size?: 'regular' | 'small';
  loading?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  title,
  variant = 'primary',
  size = 'regular',
  loading,
  disabled,
  icon,
  style,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const textColor = variant === 'primary' ? 'paper' : variant === 'text' ? 'forest' : 'ink';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      hitSlop={variant === 'text' ? 8 : undefined}
      style={({ pressed }) => [
        styles.base,
        size === 'small' ? styles.small : styles.regular,
        variant === 'primary' && { backgroundColor: pressed ? colors.ink : colors.forest },
        variant === 'secondary' && {
          backgroundColor: pressed ? colors.sand : colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        },
        variant === 'text' && [styles.textOnly, pressed && { opacity: 0.6 }],
        isDisabled && { opacity: 0.5 },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={colors[textColor]} />
      ) : (
        <>
          {icon}
          <Text variant="label" color={textColor} style={size === 'regular' && variant !== 'text' ? styles.regularLabel : undefined}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderRadius: radius.control,
  },
  regular: { minHeight: 48, paddingHorizontal: space[5] },
  small: { minHeight: 36, paddingHorizontal: space[3] },
  textOnly: { minHeight: 0, paddingHorizontal: 0, paddingVertical: space[2], alignSelf: 'flex-start' },
  regularLabel: { fontSize: 16, lineHeight: 24 },
});
