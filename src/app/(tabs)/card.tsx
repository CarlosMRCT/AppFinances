import { EmptyState, Screen, Section } from '@/components/ui';

export default function CardScreen() {
  return (
    <Screen title="Cartão & Acerto">
      <Section title="Fatura">
        <EmptyState>
          Nenhuma compra no cartão neste mês. As parcelas de meses anteriores entram aqui sozinhas.
        </EmptyState>
      </Section>
      <Section title="Acerto">
        <EmptyState>
          Quando a fatura tiver compras, aqui aparece quanto cada um deve, inclusive a parte de quem reembolsa.
        </EmptyState>
      </Section>
    </Screen>
  );
}
