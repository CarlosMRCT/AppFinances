import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { Button, Field, Segmented, Text } from '@/components/ui';
import {
  isProfileComplete,
  membershipKey,
  profileKey,
  useMyMembership,
  useMyProfile,
  type Household,
} from '@/hooks/use-household';
import { householdErrorMessage } from '@/lib/household-errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import { colors, personColors, radius, space } from '@/theme';
import { Constants, type Enums } from '@/types/database';

const COLOR_LABELS: Record<Enums<'profile_color'>, string> = { terracotta: 'Terracota', forest: 'Verde floresta' };

type Step = 'profile' | 'household' | 'invite';

/**
 * Primeiro acesso: perfil (nome, apelido, cor) e depois criar casa ou entrar com código.
 * O layout raiz só mostra esta tela enquanto faltar perfil completo ou casa.
 */
export default function OnboardingScreen() {
  const profile = useMyProfile();
  const [step, setStep] = useState<Step>(() => (isProfileComplete(profile.data) ? 'household' : 'profile'));
  const [created, setCreated] = useState<Household | null>(null);

  if (step === 'profile') return <ProfileStep onDone={() => setStep('household')} />;
  if (step === 'invite' && created) return <InviteStep household={created} />;
  return (
    <HouseholdStep
      onBack={() => setStep('profile')}
      onCreated={(household) => {
        setCreated(household);
        setStep('invite');
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Passo 1: perfil
// ---------------------------------------------------------------------------

const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'Informe seu nome.').max(80, 'Máximo de 80 caracteres.'),
  nickname: z.string().trim().min(1, 'Informe um apelido.').max(30, 'Máximo de 30 caracteres.'),
  color: z.enum(Constants.public.Enums.profile_color, { error: 'Escolha uma cor.' }),
});
type ProfileValues = z.infer<typeof profileSchema>;

function ProfileStep({ onDone }: { onDone: () => void }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const profile = useMyProfile();
  const membership = useMyMembership();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: profile.data?.display_name ?? '',
      nickname: profile.data?.nickname ?? '',
      color: profile.data?.color ?? undefined,
    },
  });

  const onSubmit = async ({ displayName, nickname, color }: ProfileValues) => {
    if (!userId) return;
    setServerError(null);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName, nickname, color })
      .eq('id', userId);
    if (error) {
      setServerError('Não foi possível salvar. Tente de novo.');
      return;
    }
    await queryClient.invalidateQueries({ queryKey: profileKey(userId) });
    // Já tem casa (ex.: perfil ficou incompleto): o layout raiz leva direto para o app.
    if (!membership.data) onDone();
  };

  return (
    <AuthScreen title="Boas-vindas" subtitle="Antes de começar, conte como quer aparecer no app.">
      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <Field
            label="Nome"
            autoComplete="name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.displayName?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="nickname"
        render={({ field }) => (
          <Field
            label="Apelido"
            placeholder="Como aparece nos lançamentos"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.nickname?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="color"
        render={({ field }) => (
          <ColorPicker value={field.value} onChange={field.onChange} error={errors.color?.message} />
        )}
      />
      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Continuar" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
      <SignOutLink />
    </AuthScreen>
  );
}

function ColorPicker({
  value,
  onChange,
  error,
}: {
  value: Enums<'profile_color'> | undefined;
  onChange: (value: Enums<'profile_color'>) => void;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text variant="label" color="inkSoft">
        Sua cor
      </Text>
      <View style={styles.colorRow}>
        {Constants.public.Enums.profile_color.map((key) => {
          const color = personColors[key];
          const selected = value === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={COLOR_LABELS[key]}
              onPress={() => onChange(key)}
              style={[styles.colorOption, { borderColor: selected ? color : colors.line }]}>
              <View style={[styles.swatch, { backgroundColor: color }]} />
              <Text>{COLOR_LABELS[key]}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text variant="caption" color="terracotta">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Passo 2: criar casa ou entrar com código
// ---------------------------------------------------------------------------

const createSchema = z.object({
  name: z.string().trim().min(1, 'Informe um nome para a casa.').max(60, 'Máximo de 60 caracteres.'),
});
const joinSchema = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/\s/g, '').toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{6}$/, 'O código tem 6 letras ou números.')),
});

function HouseholdStep({ onBack, onCreated }: { onBack: () => void; onCreated: (household: Household) => void }) {
  const [mode, setMode] = useState<'create' | 'join'>('create');

  return (
    <AuthScreen
      title="Sua casa"
      subtitle="A casa reúne os lançamentos de vocês dois. Uma pessoa cria e a outra entra com o código.">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'create', label: 'Criar casa' },
          { value: 'join', label: 'Entrar com código' },
        ]}
      />
      {mode === 'create' ? <CreateHouseholdForm onCreated={onCreated} /> : <JoinHouseholdForm />}
      <Button variant="text" title="Voltar" onPress={onBack} />
    </AuthScreen>
  );
}

function CreateHouseholdForm({ onCreated }: { onCreated: (household: Household) => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof createSchema>, unknown, z.output<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = async ({ name }: z.output<typeof createSchema>) => {
    setServerError(null);
    const { data, error } = await supabase.rpc('create_household', { name });
    if (error) {
      setServerError(householdErrorMessage(error));
      return;
    }
    onCreated(data);
  };

  return (
    <>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <Field
            label="Nome da casa"
            placeholder="Ex.: Nossa casa"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message}
          />
        )}
      />
      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Criar casa" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
    </>
  );
}

function JoinHouseholdForm() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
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
    // Com a casa no cache, o layout raiz troca para as abas.
    await queryClient.invalidateQueries({ queryKey: membershipKey(session?.user.id) });
  };

  return (
    <>
      <Controller
        control={control}
        name="code"
        render={({ field }) => (
          <Field
            label="Código de convite"
            placeholder="6 caracteres"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.code?.message}
            style={styles.codeInput}
          />
        )}
      />
      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Entrar na casa" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Passo 3: código para a outra pessoa
// ---------------------------------------------------------------------------

function InviteStep({ household }: { household: Household }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const start = async () => {
    setLoading(true);
    await queryClient.invalidateQueries({ queryKey: membershipKey(session?.user.id) });
    setLoading(false);
  };

  return (
    <AuthScreen title="Casa criada" subtitle={`Mande este código para a outra pessoa entrar em "${household.name}".`}>
      <View style={styles.codeBox}>
        <Text variant="display" selectable style={styles.code}>
          {household.invite_code}
        </Text>
      </View>
      <Text variant="caption" color="inkSoft">
        O código também fica em Ajustes.
      </Text>
      <Button title="Começar" loading={loading} onPress={() => void start()} />
    </AuthScreen>
  );
}

// ---------------------------------------------------------------------------
// Componentes locais
// ---------------------------------------------------------------------------

function SignOutLink() {
  return <Button variant="text" title="Sair da conta" onPress={() => void supabase.auth.signOut()} />;
}

const styles = StyleSheet.create({
  field: { gap: space[1] },
  colorRow: { flexDirection: 'row', gap: space[2] },
  colorOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    padding: space[3],
    borderRadius: radius.control,
    borderWidth: 2,
    backgroundColor: colors.surface,
  },
  swatch: { width: 24, height: 24, borderRadius: 12 },
  codeInput: { fontSize: 22, letterSpacing: 4, textAlign: 'center' },
  codeBox: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingVertical: space[6],
    alignItems: 'center',
  },
  code: { letterSpacing: 8 },
});
