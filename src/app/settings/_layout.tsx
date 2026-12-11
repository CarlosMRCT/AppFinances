import { Stack } from 'expo-router';

import { colors, fonts } from '@/theme';

export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.paper },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 20 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.paper },
      }}>
      <Stack.Screen name="index" options={{ title: 'Ajustes' }} />
      <Stack.Screen name="categories" options={{ title: 'Categorias' }} />
      <Stack.Screen name="fixed" options={{ title: 'Fixos' }} />
      <Stack.Screen name="savings" options={{ title: 'Caixinha' }} />
      <Stack.Screen name="budget" options={{ title: 'Orçamento' }} />
      <Stack.Screen name="documents" options={{ title: 'Documentos' }} />
    </Stack>
  );
}
