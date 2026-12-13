import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/**
 * Pessoas da casa. Cada uma tem uma cor fixa, usada em todo o app
 * (avatar, segmented, divisão da fatura). Casal = tinta. Terceiro (Mãe) = ocre,
 * a cor de "a receber".
 */
export type PersonTone = 'forest' | 'terracotta' | 'ink' | 'ochre';

export type Person = {
  /** user_id do membro. Ausente no Casal. */
  id?: string;
  /** Usado na URL (?visao=cadu). */
  slug: string;
  name: string;
  tone: PersonTone;
  /**
   * O que vai no avatar. Uma letra; duas quando outro membro da casa começa
   * com a mesma (Cadu e Clara viram "Ca" e "Cl"), para não depender só da cor.
   */
  initials?: string;
};

export const COUPLE: Person = { slug: 'casal', name: 'Casal', tone: 'ink' };

/** Só para a vitrine de componentes, que roda sem Supabase. */
export const SAMPLE_MEMBERS: Person[] = withInitials([
  { id: 'cadu', slug: 'cadu', name: 'Cadu', tone: 'forest' },
  { id: 'clara', slug: 'clara', name: 'Clara', tone: 'terracotta' },
]);

export function slugify(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'pessoa'
  );
}

type Household = {
  householdId: string | null;
  members: Person[];
  /** false enquanto a casa ainda está sendo carregada. */
  ready: boolean;
};

/** Membros da casa do usuário logado, na ordem em que entraram. */
export function useHousehold(): Household {
  const { session } = useAuth();
  const userId = session?.user.id;

  const query = useQuery({
    queryKey: ['household', userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('household_members')
        .select('household_id, user_id, joined_at, profiles(display_name, nickname, color)')
        .order('joined_at');
      if (error) throw error;
      const used = new Set<string>();
      const members = data.map((row, index): Person => {
        const name = row.profiles?.nickname?.trim() || row.profiles?.display_name?.trim() || 'Pessoa';
        let slug = slugify(name);
        if (used.has(slug)) slug = `${slug}-${index + 1}`;
        used.add(slug);
        const fallback: PersonTone = index === 0 ? 'forest' : 'terracotta';
        return { id: row.user_id, slug, name, tone: row.profiles?.color ?? fallback };
      });
      withInitials(members);
      return { householdId: data[0]?.household_id ?? null, members };
    },
  });

  return {
    householdId: query.data?.householdId ?? null,
    members: query.data?.members ?? [],
    ready: query.isSuccess || query.isError,
  };
}

function firstLetters(name: string, count: number): string {
  const letters = Array.from(name.trim().normalize('NFC')).slice(0, count).join('');
  return letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase();
}

/** Preenche initials: duas letras só quando a primeira se repete entre os membros. */
export function withInitials(members: Person[]): Person[] {
  for (const member of members) {
    const first = firstLetters(member.name, 1);
    const clash = members.some((other) => other !== member && firstLetters(other.name, 1) === first);
    member.initials = clash ? firstLetters(member.name, 2) : first;
  }
  return members;
}

/** Nome de um membro pelo user_id (para frases como "Cadu deve R$ 10,00 à Clara"). */
export function memberById(members: Person[], id: string | null | undefined): Person | undefined {
  return id ? members.find((m) => m.id === id) : undefined;
}
