import { EmptyState, Screen } from '@/components/ui';

export default function FixedScreen() {
  return (
    <Screen>
      <EmptyState>
        Nenhum fixo cadastrado. Aluguel, internet e assinaturas entram aqui uma vez e viram previsto todo mês.
      </EmptyState>
    </Screen>
  );
}
