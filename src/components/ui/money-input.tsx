import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { StyleSheet, TextInput, View } from 'react-native';

import { formatBRL } from '@/lib/money';
import { colors, radius, space, type } from '@/theme';

import { Text } from './text';

/** 12 dígitos = R$ 9.999.999.999,99: longe de qualquer gasto real e seguro como inteiro. */
const MAX_DIGITS = 12;

type MoneyInputProps = {
  label: string;
  /** Centavos (integer). */
  value: number;
  onChange: (cents: number) => void;
  error?: string;
  inSheet?: boolean;
  autoFocus?: boolean;
};

/**
 * Valor digitado em centavos, como no caixa eletrônico: 1, 2, 3 vira R$ 1,23.
 * Teclado numérico; apagar remove o último dígito.
 */
export function MoneyInput({ label, value, onChange, error, inSheet = false, autoFocus }: MoneyInputProps) {
  const Input = inSheet ? BottomSheetTextInput : TextInput;
  const display = formatBRL(value);

  return (
    <View style={styles.wrap}>
      <Text variant="label" color="inkSoft">
        {label}
      </Text>
      <Input
        accessibilityLabel={label}
        keyboardType="number-pad"
        autoFocus={autoFocus}
        value={display}
        selection={{ start: display.length, end: display.length }}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
          onChange(digits === '' ? 0 : Number(digits));
        }}
        selectionColor={colors.forest}
        style={[styles.input, error ? { borderColor: colors.terracotta } : null]}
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
    ...type.money,
    fontSize: 24,
    lineHeight: 32,
    color: colors.ink,
    minHeight: 56,
    paddingHorizontal: space[3],
    textAlign: 'right',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
  },
});
