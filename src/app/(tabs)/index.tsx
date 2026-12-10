import { PeriodHeader } from '@/components/period-header';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedView } from '@/components/themed';

export default function SummaryScreen() {
  return (
    <ThemedView style={{ flex: 1 }}>
      <PeriodHeader />
      <PlaceholderScreen title="Resumo" description="Entradas, gastos, saldo e % gasto do mês." />
    </ThemedView>
  );
}
