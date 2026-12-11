import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button, ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useMe } from '@/hooks/use-me';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function SettingsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const household = useMe().data?.household;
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
      {household ? (
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <ThemedText variant="caption" color="textSecondary">
            Casa
          </ThemedText>
          <ThemedText>{household.name}</ThemedText>
          <ThemedText variant="caption" color="textSecondary" style={styles.spaced}>
            Código de convite
          </ThemedText>
          <ThemedText selectable style={styles.code}>
            {household.invite_code}
          </ThemedText>
        </View>
      ) : null}
      <Button title="Sair" loading={signingOut} onPress={signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.md, gap: Spacing.md },
  card: { padding: Spacing.md, borderRadius: 12, gap: Spacing.xs },
  spaced: { marginTop: Spacing.sm },
  code: { fontSize: 22, letterSpacing: 4, fontWeight: '700' },
});
