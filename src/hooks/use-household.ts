import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { Tables } from '@/types/database';

export type Profile = Tables<'profiles'>;
export type Household = Tables<'households'>;
export type Membership = Tables<'household_members'> & { household: Household };

export const profileKey = (userId: string | undefined) => ['profile', userId] as const;
export const membershipKey = (userId: string | undefined) => ['membership', userId] as const;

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
