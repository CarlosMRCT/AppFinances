import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed';
import { MaxFormWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AuthScreen({ title, subtitle, children }: PropsWithChildren<{ title: string; subtitle?: string }>) {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Em telas largas o formulário não estica: fica numa coluna de leitura confortável. */}
          <View style={styles.form}>
            <ThemedText variant="title" role="heading">
              {title}
            </ThemedText>
            {subtitle ? <ThemedText color="textSecondary">{subtitle}</ThemedText> : null}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.lg },
  form: { width: '100%', maxWidth: MaxFormWidth, alignSelf: 'center', gap: Spacing.md },
});
