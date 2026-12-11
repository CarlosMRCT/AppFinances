/**
 * Pessoas da casa. Cada uma tem uma cor fixa, usada em todo o app
 * (avatar, segmented, divisão da fatura). Casal = tinta.
 */
export type PersonTone = 'forest' | 'terracotta' | 'ink';

export type Person = {
  /** Usado na URL (?visao=cadu). */
  slug: string;
  name: string;
  tone: PersonTone;
};

export const COUPLE: Person = { slug: 'casal', name: 'Casal', tone: 'ink' };

// Provisório: enquanto não existe a tabela de casa/membros no Supabase,
// os dois membros ficam fixos aqui. Trocar por uma query quando a tabela existir.
const MEMBERS: Person[] = [
  { slug: 'cadu', name: 'Cadu', tone: 'forest' },
  { slug: 'clara', name: 'Clara', tone: 'terracotta' },
];

export function useHousehold(): { members: Person[] } {
  return { members: MEMBERS };
}

/** Encontra a pessoa pelo nome (ex.: display_name do usuário logado). */
export function personByName(members: Person[], name: string | undefined): Person | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase();
  return members.find((m) => m.name.toLowerCase() === key || m.slug === key);
}
