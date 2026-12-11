import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthLayout } from '@/components/auth-layout';
import { Button, ErrorMessage, Field, TextLink } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

const schema = z.object({ email: z.email('E-mail inválido.') });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = async ({ email }: FormValues) => {
    setServerError(null);
    const trimmed = email.trim();
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/nova-senha`,
    });
    if (error) setServerError(authErrorMessage(error));
    else setSentTo(trimmed);
  };

  if (sentTo) {
    return (
      <AuthLayout
        title="Verifique seu e-mail"
        subtitle={`Se existir uma conta para ${sentTo}, enviamos um link para criar uma nova senha.`}>
        <TextLink to="/entrar">Voltar ao login</TextLink>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Esqueci a senha" subtitle="Enviaremos um link para o seu e-mail.">
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" {...register('email')} error={errors.email?.message} />
        <ErrorMessage>{serverError}</ErrorMessage>
        <Button type="submit" loading={isSubmitting}>
          Enviar link
        </Button>
      </form>
      <TextLink to="/entrar">Voltar ao login</TextLink>
    </AuthLayout>
  );
}
