import { useAuth } from '@/providers/auth-provider';
import { personByName, useHousehold, type Person } from '@/lib/household';

/** A pessoa logada, com a cor dela. Sem correspondência na casa, usa tinta. */
export function useAccount(): Pick<Person, 'name' | 'tone'> {
  const { session } = useAuth();
  const { members } = useHousehold();
  const meta = session?.user.user_metadata as { display_name?: string } | undefined;
  const name = meta?.display_name?.trim() || session?.user.email || '?';
  return personByName(members, name) ?? { name, tone: 'ink' };
}
