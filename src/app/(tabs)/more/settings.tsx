import { useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';

import { InfoRow, ListGroup, listStyles } from '@/components/list-row';
import { Button, ErrorText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** Alert.alert com botões não funciona no web; lá usamos o confirm do navegador. */
function confirmSignOut(onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm('Deseja sair da sua conta?')) onConfirm();
    return;
  }
  Alert.alert('Sair', 'Deseja sair da sua conta?', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Sair', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = () =>
    confirmSignOut(async () => {
      setError(null);
      setSigningOut(true);
      const { error: err } = await supabase.auth.signOut();
      setSigningOut(false);
      if (err) setError('Não foi possível sair. Verifique a conexão e tente de novo.');
    });

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={listStyles.screen}>
      <ListGroup title="Conta">
        <InfoRow label="E-mail" value={session?.user.email ?? 'Não informado'} last />
      </ListGroup>
      <ListGroup title="Casa">
        <InfoRow label="Código de convite" value="Disponível depois de criar a casa." last />
      </ListGroup>
      <View style={{ gap: Spacing.sm, paddingHorizontal: Spacing.md }}>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button variant="danger" title="Sair da conta" loading={signingOut} onPress={signOut} />
      </View>
    </ScrollView>
  );
}
