import { Button, EmptyState, Screen, Section, useToast } from '@/components/ui';
import { monthName } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';

export function ImportScreen() {
  const { month } = usePeriod();
  const { toast } = useToast();
  const mes = monthName(month);
  return (
    <Screen title="Importar & Dívidas">
      <Section label="Extrato do banco">
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={() => toast('Importar extrato ainda não está pronto.')}>
              Importar extrato
            </Button>
          }>
          Nenhum extrato de {mes}. Importe o arquivo do banco para conferir com o que foi lançado.
        </EmptyState>
      </Section>
      <Section label="Dívidas">
        <EmptyState>
          Nenhuma dívida anotada. Coloque aqui o que um deve ao outro e o que falta pagar fora do cartão.
        </EmptyState>
      </Section>
    </Screen>
  );
}
