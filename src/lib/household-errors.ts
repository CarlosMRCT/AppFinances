import type { PostgrestError } from '@supabase/supabase-js';

// Códigos levantados pelas RPCs create_household e join_household (ver migration).
const MESSAGES: Record<string, string> = {
  HOUSEHOLD_NOT_FOUND: 'Código não encontrado. Confira as 6 letras e números.',
  HOUSEHOLD_FULL: 'Essa casa já tem duas pessoas.',
  HOUSEHOLD_ALREADY_MEMBER: 'Você já participa de uma casa.',
  INVALID_NAME: 'Informe um nome para a casa.',
  NOT_AUTHENTICATED: 'Sua sessão expirou. Entre de novo.',
};

export function householdErrorMessage(error: PostgrestError | Error): string {
  return MESSAGES[error.message] ?? 'Não foi possível concluir. Verifique a conexão e tente de novo.';
}
