import { Stack } from 'expo-router';

export default function MoreLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Mais' }} />
      <Stack.Screen name="budget" options={{ title: 'Orçamento' }} />
      <Stack.Screen name="savings" options={{ title: 'Caixinha' }} />
      <Stack.Screen name="reconciliation" options={{ title: 'Conferência' }} />
      <Stack.Screen name="simulation" options={{ title: 'Morar juntos' }} />
      <Stack.Screen name="settings" options={{ title: 'Configurações' }} />
    </Stack>
  );
}
