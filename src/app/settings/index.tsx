import { router } from 'expo-router';
import { CaretRightIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Avatar, Button, Card, Row, Screen, Section, Text } from '@/components/ui';
import { useHousehold, useMyMembership } from '@/hooks/use-household';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import { colors, space } from '@/theme';

const caret = <CaretRightIcon size={16} color={colors.inkSoft} />;

export default function SettingsScreen() {
  const { session } = useAuth();
  const { me } = useHousehold();
  const household = useMyMembership().data?.household;
  const [signingOut, setSigningOut] = useState(false);

  const signOut = () => {
    Alert.alert('Sair', 'Sair da conta neste celular?', [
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
    <Screen>
      <Card flush>
        <Row
          last
          title={me.name}
          subtitle={session?.user.email}
          leading={<Avatar name={me.name} color={me.color} size={32} />}
        />
      </Card>

      <Section title="Da casa">
        <Card flush>
          <Row title="Categorias" trailing={caret} onPress={() => router.push('/settings/categories')} />
          <Row title="Fixos" trailing={caret} onPress={() => router.push('/settings/fixed')} />
          <Row title="Orçamento" trailing={caret} onPress={() => router.push('/settings/budget')} />
          <Row title="Caixinha" trailing={caret} onPress={() => router.push('/settings/savings')} />
          <Row last title="Documentos" trailing={caret} onPress={() => router.push('/settings/documents')} />
        </Card>
      </Section>

      <Section title="Código de convite">
        {household ? (
          <Card style={{ gap: space[1] }}>
            <Text color="inkSoft">{household.name}</Text>
            <Text variant="title" selectable style={{ letterSpacing: 4 }}>
              {household.invite_code}
            </Text>
            <Text variant="caption" color="inkSoft">
              É com ele que a outra pessoa entra na casa.
            </Text>
          </Card>
        ) : (
          <Text color="inkSoft">Carregando…</Text>
        )}
      </Section>

      <Button variant="secondary" title="Sair" loading={signingOut} onPress={signOut} />
    </Screen>
  );
}
