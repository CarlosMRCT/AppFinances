import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { MemberColorPicker } from '@/components/member-color-picker';
import { Button, Field, ThemedText } from '@/components/themed';
import { isProfileComplete, useInvalidateMe, useMe } from '@/hooks/use-me';
import { supabase } from '@/lib/supabase';

const schema = z.object({
  displayName: z.string().trim().min(1, 'Informe seu nome.').max(80, 'Máximo de 80 caracteres.'),
  nickname: z.string().trim().min(1, 'Informe um apelido.').max(30, 'Máximo de 30 caracteres.'),
  color: z
    .enum(['terracotta', 'forest'])
    .nullable()
    .refine((value) => value !== null, { error: 'Escolha uma cor.' }),
});
type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

export default function OnboardingProfileScreen() {
  const { data: me } = useMe();

  // O layout raiz só mostra o onboarding depois de carregar o perfil.
  if (!me) return null;
  if (isProfileComplete(me.profile)) return <Redirect href="/household" />;

  return (
    <ProfileForm
      userId={me.profile.id}
      defaults={{ displayName: me.profile.display_name, nickname: me.profile.nickname ?? '', color: me.profile.color }}
    />
  );
}

function ProfileForm({ userId, defaults }: { userId: string; defaults: FormInput }) {
  const invalidateMe = useInvalidateMe();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormOutput>({ resolver: zodResolver(schema), defaultValues: defaults });

  const onSubmit = async ({ displayName, nickname, color }: FormOutput) => {
    setServerError(null);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName, nickname, color })
      .eq('id', userId);
    if (error) {
      setServerError('Não foi possível salvar. Verifique a conexão e tente de novo.');
      return;
    }
    await invalidateMe();
    router.replace('/household');
  };

  const submit = () => void handleSubmit(onSubmit)();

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
            placeholder="Ex.: Cadu"
            autoComplete="nickname"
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
          <MemberColorPicker value={field.value} onChange={field.onChange} error={errors.color?.message} />
        )}
      />
      {serverError ? <ThemedText color="expense">{serverError}</ThemedText> : null}
      <Button title="Continuar" loading={isSubmitting} onPress={submit} />
      <Button variant="link" title="Sair desta conta" onPress={() => void supabase.auth.signOut()} />
    </AuthScreen>
  );
}
