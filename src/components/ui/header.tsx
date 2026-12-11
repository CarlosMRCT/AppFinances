import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '@/theme';

import { Text } from './text';

type HeaderProps = PropsWithChildren<{
  /** Em Fraunces: nome do app ou título da tela. */
  title: string;
  /** Ações à direita do título. */
  right?: ReactNode;
}>;

/** Topo fixo: título à esquerda, ações à direita, conteúdo extra embaixo, linha de 1px no fim. */
export function Header({ title, right, children }: HeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + space[2] }]}>
      <View style={styles.top}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.paper,
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 40 },
  title: { flex: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
});
