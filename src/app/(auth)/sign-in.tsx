import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { Button, Field, Text } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

const schema = z.object({
  email: z.email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
});
type FormValues = z.infer<typeof schema>;

export default function SignInScreen() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = async ({ email, password }: FormValues) => {
    setServerError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setServerError(authErrorMessage(error));
    // Com sucesso, o AuthProvider recebe a sessão e o layout raiz leva para as abas.
  };

  const submit = () => void handleSubmit(onSubmit)();

  return (
    <AuthScreen title="nosso bolso" subtitle="Entre na sua conta.">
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
            autoComplete="current-password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={submit}
            error={errors.password?.message}
          />
        )}
      />
      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Entrar" loading={isSubmitting} onPress={submit} />
      <Button variant="text" title="Esqueci a senha" onPress={() => router.navigate('/forgot-password')} />
      <Button variant="text" title="Criar conta" onPress={() => router.navigate('/sign-up')} />
    </AuthScreen>
  );
}
