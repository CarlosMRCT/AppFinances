import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, space, type } from '@/theme';

import { Text } from './text';

type FieldProps = TextInputProps & {
  label: string;
  error?: string;
  /** Dentro de um BottomSheet: usa o input da folha, que sobe junto com o teclado. */
  inSheet?: boolean;
};

export function Field({ label, error, style, inSheet = false, ...rest }: FieldProps) {
  const Input = inSheet ? BottomSheetTextInput : TextInput;
  return (
    <View style={styles.wrap}>
      <Text variant="label" color="inkSoft">
        {label}
      </Text>
      <Input
        placeholderTextColor={colors.inkSoft}
        selectionColor={colors.forest}
        style={[styles.input, error ? { borderColor: colors.terracotta } : null, style]}
        {...rest}
      />
      {error ? (
        <Text variant="caption" color="terracotta">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[1] },
  input: {
    ...type.body,
    color: colors.ink,
    minHeight: 48,
    paddingHorizontal: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
  },
});
