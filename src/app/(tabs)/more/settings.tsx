import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button, ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useMyMembership } from '@/hooks/use-household';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function SettingsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const membership = useMyMembership();
  const household = membership.data?.household;
  const [signingOut, setSigningOut] = useState(false);

  const signOut = () => {
    Alert.alert('Sair', 'Deseja sair da sua conta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await supabase.auth.signOut();
          setSigningOut(false);
        },
      },
    ]);
  };

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <View style={[styles.card, { backgroundColor: theme.surface }]}>
        <ThemedText variant="caption" color="textSecondary">
          Conta
        </ThemedText>
        <ThemedText>{session?.user.email}</ThemedText>
      </View>
      <View style={[styles.card, { backgroundColor: theme.surface }]}>
        <ThemedText variant="caption" color="textSecondary">
          Código de convite da casa
        </ThemedText>
        {household ? (
          <>
            <ThemedText>{household.name}</ThemedText>
            <ThemedText selectable style={styles.code}>
              {household.invite_code}
            </ThemedText>
          </>
        ) : (
          <ThemedText color="textSecondary">Carregando…</ThemedText>
        )}
      </View>
      <Button title="Sair" loading={signingOut} onPress={signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.md, gap: Spacing.md },
  card: { padding: Spacing.md, borderRadius: 12, gap: Spacing.xs },
  code: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: 4 },
});
