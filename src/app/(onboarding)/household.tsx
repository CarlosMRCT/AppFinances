import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ComponentProps } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { Button, Field, ThemedText } from '@/components/themed';
import { Spacing } from '@/constants/theme';
import { useInvalidateMe, useMe, type Household } from '@/hooks/use-me';
import { useTheme } from '@/hooks/use-theme';
import { householdErrorMessage } from '@/lib/household-errors';
import { supabase } from '@/lib/supabase';

type Mode = 'choose' | 'create' | 'join';

export default function OnboardingHouseholdScreen() {
  const { data: me } = useMe();
  const [mode, setMode] = useState<Mode>('choose');
  // Casa recém-criada: mostra o código antes de entrar no app.
  const [created, setCreated] = useState<Household | null>(null);

  const greeting = me?.profile.nickname ? `Oi, ${me.profile.nickname}!` : 'Sua casa';

  if (created) return <CreatedStep household={created} />;
  if (mode === 'create') return <CreateStep onBack={() => setMode('choose')} onCreated={setCreated} />;
  if (mode === 'join') return <JoinStep onBack={() => setMode('choose')} />;

  return (
    <AuthScreen title={greeting} subtitle="Os lançamentos ficam numa casa, compartilhada com quem divide as contas com você.">
      <ChoiceCard
        icon="home-outline"
        title="Criar casa"
        description="Você recebe um código de 6 caracteres para convidar a outra pessoa."
        onPress={() => setMode('create')}
      />
      <ChoiceCard
        icon="key-outline"
        title="Entrar com código"
        description="A outra pessoa já criou a casa e te passou o código."
        onPress={() => setMode('join')}
      />
      <Button variant="link" title="Sair desta conta" onPress={() => void supabase.auth.signOut()} />
    </AuthScreen>
  );
}

function ChoiceCard({
  icon,
  title,
  description,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Ionicons name={icon} size={28} color={theme.primary} />
      <View style={styles.cardText}>
        <ThemedText variant="subtitle">{title}</ThemedText>
        <ThemedText color="textSecondary">{description}</ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
    </Pressable>
  );
}

const createSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome para a casa.').max(60, 'Máximo de 60 caracteres.'),
});

function CreateStep({ onBack, onCreated }: { onBack: () => void; onCreated: (household: Household) => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: 'Nossa casa' },
  });

  const onSubmit = async ({ name }: z.infer<typeof createSchema>) => {
    setServerError(null);
    const { data, error } = await supabase.rpc('create_household', { name });
    if (error) {
      setServerError(householdErrorMessage(error));
      return;
    }
    onCreated(data);
  };

  return (
    <AuthScreen title="Criar casa" subtitle="Dá para mudar o nome depois, nas configurações.">
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <Field
            label="Nome da casa"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message}
          />
        )}
      />
      {serverError ? <ThemedText color="expense">{serverError}</ThemedText> : null}
      <Button title="Criar casa" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
      <Button variant="link" title="Voltar" onPress={onBack} />
    </AuthScreen>
  );
}

const joinSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, '').toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{6}$/, 'O código tem 6 letras e números.')),
});

function JoinStep({ onBack }: { onBack: () => void }) {
  const invalidateMe = useInvalidateMe();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof joinSchema>, unknown, z.output<typeof joinSchema>>({
    resolver: zodResolver(joinSchema),
    defaultValues: { code: '' },
  });

  const onSubmit = async ({ code }: z.output<typeof joinSchema>) => {
    setServerError(null);
    const { error } = await supabase.rpc('join_household', { invite_code: code });
    if (error) {
      setServerError(householdErrorMessage(error));
      return;
    }
    // Com a casa vinculada, o layout raiz troca o onboarding pelas abas.
    await invalidateMe();
  };

  return (
    <AuthScreen title="Entrar com código" subtitle="Peça o código para quem criou a casa. Ele aparece em Mais > Configurações.">
      <Controller
        control={control}
        name="code"
        render={({ field }) => (
          <Field
            label="Código de convite"
            placeholder="Ex.: K7M2QX"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            value={field.value}
            onChangeText={(text) => field.onChange(text.toUpperCase())}
            onBlur={field.onBlur}
            error={errors.code?.message}
            style={styles.codeInput}
          />
        )}
      />
      {serverError ? <ThemedText color="expense">{serverError}</ThemedText> : null}
      <Button title="Entrar na casa" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
      <Button variant="link" title="Voltar" onPress={onBack} />
    </AuthScreen>
  );
}

function CreatedStep({ household }: { household: Household }) {
  const theme = useTheme();
  const invalidateMe = useInvalidateMe();
  const [continuing, setContinuing] = useState(false);

  const share = () =>
    void Share.share({
      message: `Entre na casa "${household.name}" no Finanças a Dois com o código ${household.invite_code}`,
    });

  const goToApp = async () => {
    setContinuing(true);
    await invalidateMe();
    setContinuing(false);
  };

  return (
    <AuthScreen title="Casa criada" subtitle="Envie este código para a outra pessoa entrar na casa.">
      <View style={[styles.codeBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <ThemedText variant="caption" color="textSecondary">
          Código de convite
        </ThemedText>
        <ThemedText selectable style={styles.code} accessibilityLabel={household.invite_code.split('').join(' ')}>
          {household.invite_code}
        </ThemedText>
      </View>
      <Button title="Compartilhar código" onPress={share} />
      <Button variant="link" title={continuing ? 'Abrindo…' : 'Continuar para o app'} onPress={() => void goToApp()} />
      <ThemedText variant="caption" color="textSecondary" style={styles.center}>
        O código continua disponível em Mais {'>'} Configurações.
      </ThemedText>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 12,
    borderWidth: 1,
  },
  cardText: { flex: 1, gap: Spacing.xs },
  codeInput: { fontSize: 22, letterSpacing: 6, textAlign: 'center', fontWeight: '600' },
  codeBox: { alignItems: 'center', gap: Spacing.sm, padding: Spacing.lg, borderRadius: 12, borderWidth: 1 },
  code: { fontSize: 36, lineHeight: 44, letterSpacing: 8, fontWeight: '700' },
  center: { textAlign: 'center' },
});
