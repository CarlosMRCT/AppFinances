import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { AuthLayout } from '@/components/auth-layout';
import { Button, ErrorMessage, Field, TextLink } from '@/components/ui';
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

export default function SignUpPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const {
    register,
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
      options: {
        // display_name vai para raw_user_meta_data (lido pelo trigger de profiles).
        data: { display_name: displayName },
        // O link de confirmação volta para este mesmo site (local ou Vercel).
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      setServerError(authErrorMessage(error));
      return;
    }
    // Sem sessão = o projeto exige confirmação de e-mail.
    if (!data.session) setPendingConfirmation(true);
  };

  if (pendingConfirmation) {
    return (
      <AuthLayout title="Confirme seu e-mail" subtitle="Enviamos um link de confirmação. Ao abrir o link, você já entra no app.">
        <TextLink to="/entrar">Ir para o login</TextLink>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Criar conta">
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label="Seu nome" autoComplete="name" {...register('displayName')} error={errors.displayName?.message} />
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" {...register('email')} error={errors.email?.message} />
        <Field label="Senha" type="password" autoComplete="new-password" {...register('password')} error={errors.password?.message} />
        <Field label="Confirmar senha" type="password" autoComplete="new-password" {...register('confirm')} error={errors.confirm?.message} />
        <ErrorMessage>{serverError}</ErrorMessage>
        <Button type="submit" loading={isSubmitting}>
          Criar conta
        </Button>
      </form>
      <TextLink to="/entrar">Já tenho conta</TextLink>
    </AuthLayout>
  );
}
