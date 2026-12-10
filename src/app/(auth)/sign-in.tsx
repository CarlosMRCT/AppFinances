import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth-screen';
import { Button, Field, ThemedText } from '@/components/themed';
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
    <AuthScreen title="Finanças a Dois" subtitle="Entre na sua conta">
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
      {serverError ? <ThemedText color="expense">{serverError}</ThemedText> : null}
      <Button title="Entrar" loading={isSubmitting} onPress={submit} />
      <Link href="/forgot-password" asChild>
        <Button variant="link" title="Esqueci a senha" />
      </Link>
      <Link href="/sign-up" asChild>
        <Button variant="link" title="Criar conta" />
      </Link>
    </AuthScreen>
  );
}
