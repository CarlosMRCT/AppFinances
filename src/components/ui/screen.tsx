import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { Text } from './text';

type ScreenProps = PropsWithChildren<{
  /** Título da tela em Fraunces. */
  title?: string;
  scroll?: boolean;
}>;

/** Fundo papel, margens de 16, blocos separados por 24. O header fica fora (no layout). */
export function Screen({ title, scroll = true, children }: ScreenProps) {
  const body = (
    <>
      {title ? (
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </>
  );

  if (!scroll) {
    return <View style={[styles.base, styles.content]}>{body}</View>;
  }

  return (
    <ScrollView style={styles.base} contentContainerStyle={styles.content}>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  base: { flex: 1, backgroundColor: colors.paper },
  content: { padding: space[4], paddingBottom: space[10], gap: space[6] },
});
