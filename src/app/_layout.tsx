import { Fraunces_400Regular, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
} from '@expo-google-fonts/ibm-plex-sans';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Button, Text, ToastProvider } from '@/components/ui';
import { isProfileComplete, useMyMembership, useMyProfile } from '@/hooks/use-household';
import { supabase } from '@/lib/supabase';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { PeriodProvider } from '@/providers/period-provider';
import { colors, fonts, space } from '@/theme';

SplashScreen.preventAutoHideAsync();

/** Tema claro apenas, por enquanto (ver Design no CLAUDE.md). */
const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.forest,
    background: colors.paper,
    card: colors.paper,
    text: colors.ink,
    border: colors.line,
    notification: colors.terracotta,
  },
};

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [fontsLoaded, fontError] = useFonts({
    [fonts.displayRegular]: Fraunces_400Regular,
    [fonts.display]: Fraunces_600SemiBold,
    [fonts.body]: IBMPlexSans_400Regular,
    [fonts.bodyMedium]: IBMPlexSans_500Medium,
    [fonts.bodySemiBold]: IBMPlexSans_600SemiBold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
      <ThemeProvider value={navigationTheme}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <PeriodProvider>
              <ToastProvider>
                <BottomSheetModalProvider>
                  <RootNavigator fontsReady={fontsLoaded || !!fontError} />
                  <StatusBar style="dark" />
                </BottomSheetModalProvider>
              </ToastProvider>
            </PeriodProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { session, loading } = useAuth();
  const profile = useMyProfile();
  const membership = useMyMembership();

  // Com sessão, espera perfil e casa para decidir entre onboarding e app.
  const loadingSetup = !!session && (profile.isPending || membership.isPending);
  const setupError = !!session && (profile.isError || membership.isError);
  const ready = fontsReady && !loading && (!loadingSetup || setupError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  if (setupError) {
    return (
      <View style={styles.error}>
        <Text variant="title">Não foi possível carregar seus dados</Text>
        <Text color="inkSoft" style={styles.errorText}>
          Verifique a conexão e tente de novo.
        </Text>
        <Button
          title="Tentar de novo"
          onPress={() => {
            void profile.refetch();
            void membership.refetch();
          }}
        />
        <Button variant="text" title="Sair da conta" onPress={() => void supabase.auth.signOut()} />
      </View>
    );
  }

  const onboarded = isProfileComplete(profile.data) && !!membership.data;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
      {/* Sem sessão, as rotas protegidas ficam inacessíveis e o app cai no login. */}
      <Stack.Protected guard={!!session && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings" />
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
  error: { flex: 1, justifyContent: 'center', padding: space[6], gap: space[4], backgroundColor: colors.paper },
  errorText: { marginBottom: space[2] },
});
