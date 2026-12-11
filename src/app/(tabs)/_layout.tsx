import { Tabs } from 'expo-router';
import { CouchIcon, CreditCardIcon, HouseSimpleIcon, TrayArrowDownIcon, type Icon } from 'phosphor-react-native';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { useHousehold } from '@/hooks/use-household';
import { useGenerateRecurringOnMonthOpen } from '@/hooks/use-recurring';
import { LaunchProvider } from '@/providers/launch-provider';
import { usePeriod } from '@/providers/period-provider';
import { colors, fonts } from '@/theme';

function tabIcon(IconComponent: Icon) {
  function TabIcon({ color }: { color: ColorValue }) {
    return <IconComponent size={24} weight="regular" color={typeof color === 'string' ? color : colors.inkSoft} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { month } = usePeriod();
  const { householdId } = useHousehold();
  // Fixos viram previstos na primeira vez que o mês é aberto (idempotente no banco).
  useGenerateRecurringOnMonthOpen(month, householdId);

  return (
    <LaunchProvider>
      <Tabs
        screenOptions={{
          header: () => <AppHeader />,
          sceneStyle: { backgroundColor: colors.paper },
          tabBarActiveTintColor: colors.forest,
          tabBarInactiveTintColor: colors.inkSoft,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderTopColor: colors.line,
            elevation: 0,
            shadowOpacity: 0,
            height: 68 + insets.bottom,
            paddingTop: 4,
            paddingBottom: insets.bottom + 8,
          },
          tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16 },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: tabIcon(HouseSimpleIcon) }} />
        <Tabs.Screen name="card" options={{ title: 'Cartão', tabBarIcon: tabIcon(CreditCardIcon) }} />
        <Tabs.Screen name="import" options={{ title: 'Importar', tabBarIcon: tabIcon(TrayArrowDownIcon) }} />
        <Tabs.Screen name="living-together" options={{ title: 'Morar juntos', tabBarIcon: tabIcon(CouchIcon) }} />
      </Tabs>
    </LaunchProvider>
  );
}
