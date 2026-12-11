import type { AuthError } from '@supabase/supabase-js';

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).',
  user_already_exists: 'Já existe uma conta com este e-mail.',
  email_exists: 'Já existe uma conta com este e-mail.',
  weak_password: 'Senha fraca. Use pelo menos 6 caracteres.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
  otp_expired: 'Código inválido ou expirado. Peça um novo.',
  same_password: 'A nova senha precisa ser diferente da atual.',
};

export function authErrorMessage(error: AuthError): string {
  return (error.code && MESSAGES[error.code]) || error.message || 'Algo deu errado. Tente de novo.';
}
