import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { Button, ThemedText, ThemedView } from '@/components/themed';
import { Colors, Spacing } from '@/constants/theme';
import { isProfileComplete, useMyMembership, useMyProfile } from '@/hooks/use-household';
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
  const profile = useMyProfile();
  const membership = useMyMembership();

  // Com sessão, espera perfil e casa para decidir entre onboarding e app.
  const loadingSetup = !!session && (profile.isPending || membership.isPending);
  const setupError = !!session && (profile.isError || membership.isError);
  const ready = !loading && (!loadingSetup || setupError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  if (setupError) {
    return (
      <ThemedView style={styles.error}>
        <ThemedText variant="subtitle">Não foi possível carregar seus dados</ThemedText>
        <ThemedText color="textSecondary" style={styles.errorText}>
          Verifique a conexão e tente de novo.
        </ThemedText>
        <Button
          title="Tentar de novo"
          onPress={() => {
            void profile.refetch();
            void membership.refetch();
          }}
        />
        <Button variant="link" title="Sair da conta" onPress={() => void supabase.auth.signOut()} />
      </ThemedView>
    );
  }

  const onboarded = isProfileComplete(profile.data) && !!membership.data;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Sem sessão, as rotas protegidas ficam inacessíveis e o app cai no login. */}
      <Stack.Protected guard={!!session && onboarded}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', padding: Spacing.lg, gap: Spacing.md },
  errorText: { marginBottom: Spacing.sm },
});
