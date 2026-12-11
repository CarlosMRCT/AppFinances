import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, Outlet } from 'react-router';
import { z } from 'zod';

import { Button, Field, Text, buttonClasses } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** Telas de entrada: só sem sessão. Com sessão, vai para o Início. */
export function AuthLayout() {
  const { session, loading } = useAuth();
  if (loading) return null;
  if (session) return <Navigate to="/" replace />;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center px-4 py-10 pt-safe">
      <p className="mb-10 font-display text-[28px] leading-8 font-[520] tracking-[-0.01em] text-ink">nosso bolso</p>
      <Outlet />
    </main>
  );
}

function AuthForm({
  title,
  subtitle,
  onSubmit,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onSubmit: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex flex-col gap-4">
      <div className="mb-2">
        <Text variant="title">{title}</Text>
        {subtitle ? <Text tone="soft" className="mt-1">{subtitle}</Text> : null}
      </div>
      {children}
      {footer ? <div className="mt-2 flex flex-col items-start gap-2">{footer}</div> : null}
    </form>
  );
}

function ServerError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-[14px] leading-5 text-terracotta">
      {message}
    </p>
  ) : null;
}

const signInSchema = z.object({
  email: z.email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
});

export function SignInScreen() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });

  return (
    <AuthForm
      title="Entrar"
      onSubmit={handleSubmit(async ({ email, password }) => {
        setServerError(null);
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setServerError(authErrorMessage(error));
      })}
      footer={
        <>
          <Link to="/esqueci-a-senha" className={buttonClasses({ variant: 'text', size: 'sm' })}>
            Esqueci a senha
          </Link>
          <Link to="/criar-conta" className={buttonClasses({ variant: 'text', size: 'sm' })}>
            Criar conta
          </Link>
        </>
      }>
      <Field label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
      <Field
        label="Senha"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <ServerError message={serverError} />
      <Button type="submit" block loading={isSubmitting}>
        Entrar
      </Button>
    </AuthForm>
  );
}

const signUpSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Informe seu nome.'),
    email: z.email('E-mail inválido.'),
    password: z.string().min(6, 'Mínimo de 6 caracteres.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'As senhas não conferem.' });

export function SignUpScreen() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirm: '' },
  });

  if (pendingConfirmation) {
    return (
      <div className="flex flex-col gap-4">
        <Text variant="title">Confirme seu e-mail</Text>
        <Text tone="soft">Mandamos um link de confirmação. Depois de confirmar, volte aqui e entre.</Text>
        <Link to="/entrar" className={buttonClasses({ variant: 'primary', block: true })}>
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <AuthForm
      title="Criar conta"
      onSubmit={handleSubmit(async ({ displayName, email, password }) => {
        setServerError(null);
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          // display_name vai para raw_user_meta_data; o app usa para o avatar e a cor da pessoa.
          options: { data: { display_name: displayName } },
        });
        if (error) return setServerError(authErrorMessage(error));
        // Sem sessão = o projeto exige confirmação de e-mail.
        if (!data.session) setPendingConfirmation(true);
      })}
      footer={
        <Link to="/entrar" className={buttonClasses({ variant: 'text', size: 'sm' })}>
          Já tenho conta
        </Link>
      }>
      <Field label="Seu nome" autoComplete="name" error={errors.displayName?.message} {...register('displayName')} />
      <Field label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
      <Field
        label="Senha"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Field
        label="Confirmar senha"
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register('confirm')}
      />
      <ServerError message={serverError} />
      <Button type="submit" block loading={isSubmitting}>
        Criar conta
      </Button>
    </AuthForm>
  );
}

/**
 * Recuperação por código (OTP): requer que o template "Reset Password" do
 * Supabase mostre {{ .Token }} (ver README).
 */
export function ForgotPasswordScreen() {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) return setError('E-mail inválido.');
    setError(null);
    setLoading(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(trimmed);
    setLoading(false);
    if (err) setError(authErrorMessage(err));
    else setStep('code');
  };

  const resetPassword = async () => {
    if (code.trim().length < 6) return setError('Informe o código que chegou por e-mail.');
    if (password.length < 6) return setError('A nova senha precisa ter pelo menos 6 caracteres.');
    setError(null);
    setLoading(true);
    const { error: otpError } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
    if (otpError) {
      setLoading(false);
      return setError(authErrorMessage(otpError));
    }
    // verifyOtp já abre a sessão; trocada a senha, o app leva para o Início.
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) setError(authErrorMessage(updateError));
  };

  if (step === 'email') {
    return (
      <AuthForm
        title="Esqueci a senha"
        subtitle="Mandamos um código para o seu e-mail."
        onSubmit={() => void sendCode()}
        footer={
          <Link to="/entrar" className={buttonClasses({ variant: 'text', size: 'sm' })}>
            Voltar para o login
          </Link>
        }>
        <Field label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <ServerError message={error} />
        <Button type="submit" block loading={loading}>
          Enviar código
        </Button>
      </AuthForm>
    );
  }

  return (
    <AuthForm
      title="Nova senha"
      subtitle={`Digite o código enviado para ${email.trim()}.`}
      onSubmit={() => void resetPassword()}
      footer={
        <Button variant="text" size="sm" onClick={() => void sendCode()}>
          Reenviar código
        </Button>
      }>
      <Field
        label="Código"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <Field
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <ServerError message={error} />
      <Button type="submit" block loading={loading}>
        Salvar nova senha
      </Button>
    </AuthForm>
  );
}
