import { memberById, personName, useHousehold, type Person } from '@/lib/household';
import { useAuth } from '@/providers/auth-provider';

/** A pessoa logada, com a cor dela. Sem casa ainda, usa o nome do cadastro e tinta. */
export function useAccount(): Pick<Person, 'name' | 'tone' | 'initials'> & { id?: string } {
  const { session } = useAuth();
  const { members } = useHousehold();
  const member = memberById(members, session?.user.id);
  if (member) return member;
  const meta = session?.user.user_metadata as { display_name?: string } | undefined;
  const name = meta?.display_name?.trim() ? personName(null, meta.display_name) : session?.user.email || '?';
  return { id: session?.user.id, name, tone: 'ink' };
}
