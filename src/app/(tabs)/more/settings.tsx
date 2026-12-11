import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button, ErrorText, ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }]}>
      <ThemedText variant="caption" color="textSecondary">
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = () => {
    Alert.alert('Sair', 'Deseja sair da sua conta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          setError(null);
          setSigningOut(true);
          const { error: err } = await supabase.auth.signOut();
          setSigningOut(false);
          if (err) setError('Não foi possível sair. Verifique a conexão e tente de novo.');
        },
      },
    ]);
  };

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <View>
        <Row label="Conta">
          <ThemedText>{session?.user.email ?? 'E-mail não disponível'}</ThemedText>
        </Row>
        <Row label="Código de convite da casa">
          <ThemedText color="textSecondary">Disponível depois de criar a casa.</ThemedText>
        </Row>
      </View>
      <View style={styles.actions}>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button variant="destructive" title="Sair da conta" loading={signingOut} onPress={signOut} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: Spacing.lg, gap: Spacing.lg },
  row: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actions: { paddingHorizontal: Spacing.md, gap: Spacing.sm },
});
