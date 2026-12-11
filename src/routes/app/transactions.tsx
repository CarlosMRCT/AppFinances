import { Page } from '@/components/page';
import { PeriodHeader } from '@/components/period-header';
import { Placeholder } from '@/components/placeholder';

export default function TransactionsPage() {
  return (
    <Page title="Lançamentos">
      <PeriodHeader />
      <Placeholder title="Lançamentos" description="Lista do mês agrupada por dia." />
    </Page>
  );
}
