import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/themed';
import { Colors } from '@/constants/theme';
import { isOnboarded, useMe } from '@/hooks/use-me';
import { supabase } from '@/lib/supabase';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { PeriodProvider } from '@/providers/period-provider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  const [queryClient] = useState(() => new QueryClient());
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.background,
          text: colors.text,
          border: colors.border,
        },
      }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PeriodProvider>
            <RootNavigator />
            <StatusBar style="auto" />
          </PeriodProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useAuth();
  const me = useMe();

  // Com sessão, espera o perfil carregar para decidir entre onboarding e abas.
  const loadingMe = !!session && me.isPending;
  const ready = !loading && !loadingMe;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (session && me.isError) return <LoadError onRetry={() => void me.refetch()} retrying={me.isFetching} />;

  const onboarded = !!me.data && isOnboarded(me.data);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Sem sessão, as rotas protegidas ficam inacessíveis e o app cai no login. */}
      <Stack.Protected guard={!!session && onboarded}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !onboarded}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

function LoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <AuthScreen title="Não foi possível carregar" subtitle="Verifique a conexão com a internet e tente de novo.">
      <Button title="Tentar de novo" loading={retrying} onPress={onRetry} />
      <Button variant="link" title="Sair desta conta" onPress={() => void supabase.auth.signOut()} />
    </AuthScreen>
  );
}
