import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { ViewMode } from '@/providers/period-provider';
import type { PersonColor } from '@/theme';
import type { Tables } from '@/types/database';

export type Profile = Tables<'profiles'>;
export type Household = Tables<'households'>;
export type Membership = Tables<'household_members'> & { household: Household };

export const profileKey = (userId: string | undefined) => ['profile', userId] as const;
export const membershipKey = (userId: string | undefined) => ['membership', userId] as const;
export const membersKey = (householdId: string | undefined) => ['members', householdId] as const;

/** Profile do usuário logado (criado pelo trigger no cadastro). */
export function useMyProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: profileKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).single();
      if (error) throw error;
      return data;
    },
  });
}

/** Casa do usuário logado, ou null se ainda não criou/entrou numa. */
export function useMyMembership() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: membershipKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Membership | null> => {
      const { data, error } = await supabase
        .from('household_members')
        .select('*, household:households!inner(*)')
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function isProfileComplete(profile: Profile | undefined): boolean {
  return !!profile && profile.display_name.trim() !== '' && !!profile.nickname && !!profile.color;
}

/** Uma pessoa da casa (ou o Casal, com id nulo). */
export type Member = { id: string | null; name: string; color: PersonColor };

export const COUPLE: Member = { id: null, name: 'Casal', color: 'ink' };

function toMember(profile: Profile): Member {
  return {
    id: profile.id,
    name: profile.nickname?.trim() || profile.display_name.trim() || 'Sem nome',
    color: profile.color ?? 'ink',
  };
}

/** Profiles visíveis pela RLS: o meu e o de quem divide a casa comigo. */
export function useHouseholdProfiles() {
  const membership = useMyMembership();
  const householdId = membership.data?.household_id;
  return useQuery({
    queryKey: membersKey(householdId),
    enabled: !!householdId,
    queryFn: async (): Promise<Profile[]> => {
      const { data, error } = await supabase.from('profiles').select('*');
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Os dois da casa e o Casal. Cada pessoa tem cor fixa (escolhida no onboarding).
 * partner é null enquanto a outra pessoa não entrou com o código.
 */
export function useHousehold(): {
  householdId: string | null;
  me: Member;
  partner: Member | null;
  couple: Member;
} {
  const { session } = useAuth();
  const userId = session?.user.id;
  const membership = useMyMembership();
  const profiles = useHouseholdProfiles();

  return useMemo(() => {
    const list = profiles.data ?? [];
    const mine = list.find((p) => p.id === userId);
    const other = list.find((p) => p.id !== userId);
    return {
      householdId: membership.data?.household_id ?? null,
      me: mine ? toMember(mine) : { id: userId ?? null, name: 'Eu', color: 'forest' },
      partner: other ? toMember(other) : null,
      couple: COUPLE,
    };
  }, [profiles.data, userId, membership.data]);
}

/** Pessoa da visão selecionada no header. Casal = id nulo (tudo da casa). */
export function useViewMember(view: ViewMode): Member {
  const { me, partner, couple } = useHousehold();
  if (view === 'me') return me;
  if (view === 'partner') return partner ?? couple;
  return couple;
}
