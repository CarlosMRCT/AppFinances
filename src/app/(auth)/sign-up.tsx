import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { Button, ErrorText, Field } from '@/components/themed';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

const schema = z
  .object({
    displayName: z.string().trim().min(1, 'Informe seu nome.'),
    email: z.email('E-mail inválido.'),
    password: z.string().min(6, 'Mínimo de 6 caracteres.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem.' });
type FormValues = z.infer<typeof schema>;

export default function SignUpScreen() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: '', email: '', password: '', confirm: '' },
  });

  const onSubmit = async ({ displayName, email, password }: FormValues) => {
    setServerError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // display_name vai para raw_user_meta_data; o trigger de profiles (Prompt 2) lê daqui.
      options: { data: { display_name: displayName } },
    });
    if (error) {
      setServerError(authErrorMessage(error));
      return;
    }
    // Sem sessão = o projeto exige confirmação de e-mail.
    if (!data.session) setPendingConfirmation(true);
  };

  const submit = () => void handleSubmit(onSubmit)();

  if (pendingConfirmation) {
    return (
      <AuthScreen title="Confirme seu e-mail" subtitle="Enviamos um link de confirmação. Depois de confirmar, volte e entre.">
        <Button title="Ir para o login" onPress={() => router.navigate('/sign-in')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Criar conta">
      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <Field
            label="Seu nome"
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
        name="email"
        render={({ field }) => (
          <Field
            label="E-mail"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.email?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <Field
            label="Senha"
            secureTextEntry
            autoComplete="new-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.password?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="confirm"
        render={({ field }) => (
          <Field
            label="Confirmar senha"
            secureTextEntry
            autoComplete="new-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            returnKeyType="done"
            onSubmitEditing={submit}
            error={errors.confirm?.message}
          />
        )}
      />
      {serverError ? <ErrorText>{serverError}</ErrorText> : null}
      <Button title="Criar conta" loading={isSubmitting} onPress={submit} />
      <Button variant="link" title="Já tenho conta" onPress={() => router.navigate('/sign-in')} />
    </AuthScreen>
  );
}
