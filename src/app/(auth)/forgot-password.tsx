import { router } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button, ErrorText, Field, ThemedText } from '@/components/themed';
import { authErrorMessage } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

/**
 * Recuperação por código (OTP) em vez de link: funciona no Expo Go sem deep link.
 * Requer que o template "Reset Password" do Supabase mostre {{ .Token }} (ver README).
 */
export default function ForgotPasswordScreen() {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sendCode = async () => {
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError('E-mail inválido.');
      return;
    }
    setError(null);
    setLoading(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(trimmed);
    setLoading(false);
    if (err) {
      setError(authErrorMessage(err));
      return;
    }
    // Na etapa do código, o link "Reenviar" precisa de retorno visível.
    setNotice(step === 'code' ? 'Código reenviado.' : null);
    setStep('code');
  };

  const resetPassword = async () => {
    if (code.trim().length < 6) {
      setError('Informe o código recebido por e-mail.');
      return;
    }
    if (password.length < 6) {
      setError('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const { error: otpError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'recovery',
    });
    if (otpError) {
      setLoading(false);
      setError(authErrorMessage(otpError));
      return;
    }
    // verifyOtp já abre a sessão; ao trocar a senha, o layout raiz leva para as abas.
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) setError(authErrorMessage(updateError));
  };

  if (step === 'email') {
    return (
      <AuthScreen title="Esqueci a senha" subtitle="Enviaremos um código para o seu e-mail.">
        <Field
          label="E-mail"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          returnKeyType="send"
          onSubmitEditing={sendCode}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button title="Enviar código" loading={loading} onPress={sendCode} />
        <Button variant="link" title="Voltar ao login" onPress={() => router.navigate('/sign-in')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Nova senha" subtitle={`Digite o código enviado para ${email.trim()}.`}>
      <Field
        label="Código"
        numeric
        keyboardType="number-pad"
        autoComplete="one-time-code"
        value={code}
        onChangeText={setCode}
      />
      <Field
        label="Nova senha"
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
        returnKeyType="done"
        onSubmitEditing={resetPassword}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? (
        <ThemedText color="textSecondary" accessibilityLiveRegion="polite">
          {notice}
        </ThemedText>
      ) : null}
      <Button title="Salvar nova senha" loading={loading} onPress={resetPassword} />
      <Button variant="link" title="Reenviar código" onPress={sendCode} />
    </AuthScreen>
  );
}
