import { useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import type { Tables } from '@/types/database';

export type Profile = Tables<'profiles'>;
export type Household = Tables<'households'>;

export type Me = {
  profile: Profile;
  household: Household | null;
  role: Tables<'household_members'>['role'] | null;
};

export function meQueryKey(userId: string | undefined) {
  return ['me', userId] as const;
}

async function fetchMe(userId: string): Promise<Me> {
  const [profileResult, memberResult] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('household_members').select('role, households(*)').eq('user_id', userId).maybeSingle(),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (memberResult.error) throw memberResult.error;

  return {
    profile: profileResult.data,
    household: memberResult.data?.households ?? null,
    role: memberResult.data?.role ?? null,
  };
}

/** Perfil e casa do usuário logado. A chave inclui o id para não misturar contas no mesmo aparelho. */
export function useMe() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: meQueryKey(userId),
    queryFn: () => fetchMe(userId!),
    enabled: !!userId,
  });
}

export function useInvalidateMe() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  return () => queryClient.invalidateQueries({ queryKey: meQueryKey(session?.user.id) });
}

export function isProfileComplete(profile: Profile): boolean {
  return !!profile.nickname && !!profile.color;
}

/** Onboarding termina com perfil preenchido e casa criada ou vinculada. */
export function isOnboarded(me: Me): boolean {
  return isProfileComplete(me.profile) && !!me.household;
}
