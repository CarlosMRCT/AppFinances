import { EmptyState, Screen } from '@/components/ui';

export default function LivingTogetherScreen() {
  return (
    <Screen title="Morar juntos">
      <EmptyState>
        Ainda sem simulação. Anote aluguel, condomínio, mercado e contas da casa para ver quanto cada um paga por mês.
      </EmptyState>
    </Screen>
  );
}
