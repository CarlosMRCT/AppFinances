import { Page } from '@/components/page';
import { PeriodHeader } from '@/components/period-header';
import { Placeholder } from '@/components/placeholder';

export default function SummaryPage() {
  return (
    <Page title="Resumo">
      <PeriodHeader />
      <Placeholder title="Resumo" description="Entradas, gastos, saldo e % gasto do mês." />
    </Page>
  );
}
