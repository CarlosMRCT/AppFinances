import type { PostgrestError } from '@supabase/supabase-js';

/** Mensagens das RPCs create_household/join_household (raise exception no SQL). */
const MESSAGES: Record<string, string> = {
  not_authenticated: 'Sua sessão expirou. Entre de novo.',
  already_in_household: 'Você já faz parte de uma casa.',
  invalid_invite_code: 'Código não encontrado. Confira com quem criou a casa.',
  household_full: 'Essa casa já tem duas pessoas.',
  invalid_name: 'Informe um nome para a casa.',
};

export function householdErrorMessage(error: PostgrestError | Error): string {
  return MESSAGES[error.message] ?? 'Algo deu errado. Tente de novo.';
}
