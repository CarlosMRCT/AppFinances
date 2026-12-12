import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useWindowDimensions, type ColorValue } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  // Tablet deitado e desktop: abas viram barra lateral, em vez de uma barra de 1280 px no rodapé.
  const wide = width >= 1024;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarStyle: { borderColor: theme.border },
        // Na lateral, item ativo com fundo neutro: a cor de destaque fica no texto e no ícone.
        tabBarActiveBackgroundColor: wide ? theme.surface : undefined,
        // O item lateral padrão tem 42 px; a altura de linha leva o alvo a 44 px ou mais.
        tabBarLabelStyle: wide ? { lineHeight: 30 } : undefined,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Resumo', tabBarIcon: tabIcon('pie-chart-outline') }} />
      <Tabs.Screen name="transactions" options={{ title: 'Lançamentos', tabBarIcon: tabIcon('list-outline') }} />
      <Tabs.Screen name="card" options={{ title: 'Cartão', tabBarIcon: tabIcon('card-outline') }} />
      <Tabs.Screen
        name="more"
        options={{ title: 'Mais', headerShown: false, tabBarIcon: tabIcon('ellipsis-horizontal-circle-outline') }}
      />
    </Tabs>
  );
}
