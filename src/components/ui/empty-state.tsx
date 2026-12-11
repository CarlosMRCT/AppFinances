import { StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme';

import { Button } from './button';
import { Text } from './text';

type EmptyStateProps = {
  /** Uma frase útil: o que vai aparecer aqui e como começar. */
  children: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Estado vazio: frase escrita à mão, sem ilustração. Borda tracejada, como página em branco do caderno. */
export function EmptyState({ children, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.box}>
      <Text color="inkSoft">{children}</Text>
      {actionLabel && onAction ? <Button variant="text" title={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: space[1],
    padding: space[4],
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
});
