import { PeriodHeader } from '@/components/period-header';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedView } from '@/components/themed';

export default function TransactionsScreen() {
  return (
    <ThemedView style={{ flex: 1 }}>
      <PeriodHeader />
      <PlaceholderScreen title="Lançamentos" description="Lista do mês agrupada por dia." />
    </ThemedView>
  );
}
