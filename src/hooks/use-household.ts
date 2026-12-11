import { useMemo } from 'react';

import { useAuth } from '@/providers/auth-provider';
import type { PersonColor } from '@/theme';

export type Member = { name: string; color: PersonColor };

/**
 * Os dois da casa. Cada pessoa tem cor fixa: Cadu verde floresta, Clara terracota, Casal tinta.
 * Provisório: enquanto a tabela de membros da casa não existe, o nome de quem está logado vem do
 * cadastro (display_name) e o outro membro é deduzido do par conhecido.
 */
const KNOWN: { name: string; color: PersonColor; match: RegExp }[] = [
  { name: 'Cadu', color: 'forest', match: /^(cadu|carlos)\b/i },
  { name: 'Clara', color: 'terracotta', match: /^clara\b/i },
];

export const COUPLE: Member = { name: 'Casal', color: 'ink' };

export function useHousehold(): { me: Member; partner: Member; couple: Member } {
  const { session } = useAuth();
  const displayName: string = session?.user.user_metadata?.display_name ?? '';

  return useMemo(() => {
    const meIndex = Math.max(
      KNOWN.findIndex((m) => m.match.test(displayName.trim())),
      0,
    );
    const known = KNOWN[meIndex];
    const other = KNOWN[1 - meIndex];
    return {
      me: { name: known.name, color: known.color },
      partner: { name: other.name, color: other.color },
      couple: COUPLE,
    };
  }, [displayName]);
}
