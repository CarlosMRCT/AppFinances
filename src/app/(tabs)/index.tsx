import { View } from 'react-native';

import { Card, EmptyState, Money, ProgressBar, Screen, Section, Text } from '@/components/ui';
import { formatMonth } from '@/lib/month';
import { usePeriod } from '@/providers/period-provider';
import { space } from '@/theme';

/**
 * Por enquanto ainda não há lançamentos no banco: os totais são a soma de uma lista vazia.
 * Quando a tabela existir, saldo, gasto e orçamento vêm de query, nunca digitados.
 */
const NO_TRANSACTIONS = { balance: 0, spent: 0, committed: 0, budget: 0 };

export default function HomeScreen() {
  const { month } = usePeriod();
  const { balance, spent, committed, budget } = NO_TRANSACTIONS;
  const monthName = formatMonth(month).split(' ')[0].toLocaleLowerCase('pt-BR');

  return (
    <Screen>
      <View style={{ gap: space[1] }}>
        <Text variant="caption" color="inkSoft">
          Saldo do mês
        </Text>
        <Money cents={balance} size="display" style={{ textAlign: 'left' }} />
      </View>

      <Card style={{ gap: space[3] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
          <Text variant="label">Gasto do mês</Text>
          <Money cents={-spent} tone="neutral" />
        </View>
        <ProgressBar value={spent} committed={committed} total={budget} accessibilityLabel="Gasto do mês" />
      </Card>

      <Section title="Lançamentos">
        <EmptyState>
          {`Nada lançado em ${monthName}. Comece pelo salário e pelos fixos: o saldo se ajusta sozinho a cada lançamento.`}
        </EmptyState>
      </Section>
    </Screen>
  );
}
