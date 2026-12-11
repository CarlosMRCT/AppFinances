import { Link, useLocation } from 'react-router';

import { Button, EmptyState, Screen, Section, buttonClasses } from '@/components/ui';
import { monthName } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';
import { useLaunch } from '@/providers/launch-provider';

export function HomeScreen() {
  const { month, person } = usePeriod();
  const { openLaunch } = useLaunch();
  const { search } = useLocation();
  const mes = monthName(month);

  return (
    <Screen>
      <Section label={`Saldo de ${mes} · ${person.name}`}>
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={openLaunch}>
              Lançar o primeiro
            </Button>
          }>
          Nada lançado em {mes} ainda. Comece pelo que já entrou na conta, como o salário, e o saldo aparece aqui.
        </EmptyState>
      </Section>

      <Section label="Orçamento do mês">
        <EmptyState
          action={
            <Link to={`/ajustes/orcamento${search}`} className={buttonClasses({ variant: 'text', size: 'sm' })}>
              Definir orçamento
            </Link>
          }>
          Sem orçamento por categoria. Com ele, dá para ver aqui quanto do mês já foi e quanto ainda está comprometido.
        </EmptyState>
      </Section>
    </Screen>
  );
}
