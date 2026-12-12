import type { Href } from 'expo-router';
import { ScrollView } from 'react-native';

import { LinkRow, ListGroup, listStyles } from '@/components/list-row';
import { useTheme } from '@/hooks/use-theme';

const ITEMS: { href: Href; label: string }[] = [
  { href: '/more/budget', label: 'Orçamento' },
  { href: '/more/savings', label: 'Caixinha' },
  { href: '/more/reconciliation', label: 'Conferência' },
  { href: '/more/simulation', label: 'Simulação' },
];

export default function MoreScreen() {
  const theme = useTheme();
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={listStyles.screen}>
      <ListGroup>
        {ITEMS.map((item, index) => (
          <LinkRow key={item.label} href={item.href} label={item.label} last={index === ITEMS.length - 1} />
        ))}
      </ListGroup>
      <ListGroup>
        <LinkRow href="/more/settings" label="Configurações" last />
      </ListGroup>
    </ScrollView>
  );
}
