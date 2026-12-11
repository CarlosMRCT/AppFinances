import { EmptyState, Screen, Section } from '@/components/ui';
import { monthName } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';

export function CardScreen() {
  const { month } = usePeriod();
  const mes = monthName(month);
  return (
    <Screen title="Cartão & Acerto">
      <Section label={`Fatura de ${mes}`}>
        <EmptyState>
          Nenhuma compra no cartão em {mes}. Quando lançar uma compra no crédito, a fatura e as parcelas aparecem aqui.
        </EmptyState>
      </Section>
      <Section label="Acerto">
        <EmptyState>
          Nada para acertar. Se alguém pagou a parte do outro, ou da mãe, o valor de cada um aparece aqui.
        </EmptyState>
      </Section>
    </Screen>
  );
}
