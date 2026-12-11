import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthLayout } from '@/components/auth-layout';
import { Button, ErrorMessage, Field, TextLink } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

const schema = z.object({
  email: z.email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
});
type FormValues = z.infer<typeof schema>;

export default function SignInPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = async ({ email, password }: FormValues) => {
    setServerError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setServerError(authErrorMessage(error));
    // Com sucesso, o AuthProvider recebe a sessão e o GuestOnly leva para o app.
  };

  return (
    <AuthLayout title="Entrar" subtitle="Finanças pessoais e do casal.">
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" {...register('email')} error={errors.email?.message} />
        <Field label="Senha" type="password" autoComplete="current-password" {...register('password')} error={errors.password?.message} />
        <ErrorMessage>{serverError}</ErrorMessage>
        <Button type="submit" loading={isSubmitting}>
          Entrar
        </Button>
      </form>
      <TextLink to="/esqueci-a-senha">Esqueci a senha</TextLink>
      <TextLink to="/cadastro">Criar conta</TextLink>
    </AuthLayout>
  );
}
