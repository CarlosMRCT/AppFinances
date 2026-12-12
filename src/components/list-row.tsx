import { Ionicons } from '@expo/vector-icons';
import { Link, type Href } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed';
import { MaxContentWidth, MinTouch, Spacing } from '@/constants/theme';
import { useFocusRing } from '@/hooks/use-focus-ring';
import { useTheme } from '@/hooks/use-theme';

/** Lista agrupada: linhas separadas por fio fino, sem cartões. */
export function ListGroup({ title, children }: PropsWithChildren<{ title?: string }>) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      {title ? (
        <ThemedText variant="caption" color="textSecondary" role="heading" style={styles.groupTitle}>
          {title}
        </ThemedText>
      ) : null}
      <View style={[styles.groupBody, { borderColor: theme.border }]}>{children}</View>
    </View>
  );
}

/** Linha que navega para outra tela. No web vira um link de verdade (Tab, Enter, abrir em nova aba). */
export function LinkRow({ href, label, last }: { href: Href; label: string; last?: boolean }) {
  const theme = useTheme();
  const { focusProps, ringStyle } = useFocusRing();
  const [pressed, setPressed] = useState(false);
  // Link com asChild não aceita estilo em função nem em array: estado "pressionado" manual e estilo achatado.
  return (
    <Link href={href} asChild>
      <Pressable
        {...focusProps}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          styles.row,
          !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
          pressed && { backgroundColor: theme.surface },
          ringStyle,
        ])}>
        <ThemedText style={styles.label}>{label}</ThemedText>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} accessible={false} />
      </Pressable>
    </Link>
  );
}

/** Linha somente leitura: rótulo e valor. */
export function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.info,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
      ]}>
      <ThemedText variant="caption" color="textSecondary">
        {label}
      </ThemedText>
      <ThemedText selectable>{value}</ThemedText>
    </View>
  );
}

export const listStyles = StyleSheet.create({
  screen: { padding: Spacing.md, gap: Spacing.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
});

const styles = StyleSheet.create({
  group: { gap: Spacing.xs },
  groupTitle: { paddingHorizontal: Spacing.md },
  groupBody: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MinTouch + 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  label: { flex: 1 },
  info: { gap: 2, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 4 },
});
