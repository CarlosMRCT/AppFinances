import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';

import { AuthLayout } from '@/components/auth-layout';
import { Button, ErrorMessage, Field, TextLink } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

const schema = z
  .object({
    password: z.string().min(6, 'Mínimo de 6 caracteres.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem.' });
type FormValues = z.infer<typeof schema>;

/**
 * Destino do link de redefinição de senha. O supabase-js lê o token da URL
 * (detectSessionInUrl) e abre uma sessão de recuperação; aqui só trocamos a senha.
 */
export default function NewPasswordPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = async ({ password }: FormValues) => {
    setServerError(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setServerError(authErrorMessage(error));
    else navigate('/', { replace: true });
  };

  if (!session) {
    return (
      <AuthLayout title="Link inválido ou expirado" subtitle="Peça um novo link para redefinir a senha.">
        <TextLink to="/esqueci-a-senha">Pedir novo link</TextLink>
        <TextLink to="/entrar">Voltar ao login</TextLink>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Nova senha" subtitle={session.user.email}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label="Nova senha" type="password" autoComplete="new-password" {...register('password')} error={errors.password?.message} />
        <Field label="Confirmar nova senha" type="password" autoComplete="new-password" {...register('confirm')} error={errors.confirm?.message} />
        <ErrorMessage>{serverError}</ErrorMessage>
        <Button type="submit" loading={isSubmitting}>
          Salvar nova senha
        </Button>
      </form>
    </AuthLayout>
  );
}
