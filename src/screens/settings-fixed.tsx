import { Avatar, EmptyState, Money, Row, RowList, Text } from '@/components/ui';
import { COUPLE, memberById, useHousehold } from '@/lib/household';
import { PAYMENT_LABEL, useRecurringItems } from '@/lib/ledger';

/** Ajustes > Fixos: o que se repete todo mês. Por enquanto só a lista. */
export function FixedSettingsScreen() {
  const { members } = useHousehold();
  const items = useRecurringItems();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Text variant="title">Fixos</Text>
        <Text variant="caption">O que se repete todo mês. O total do mês aparece no Início.</Text>
      </div>
      {items.isPending ? (
        <Text tone="soft">Carregando…</Text>
      ) : items.isError ? (
        <EmptyState>Não deu para carregar os fixos. Confira a conexão.</EmptyState>
      ) : items.data.length === 0 ? (
        <EmptyState>Nenhum fixo cadastrado. Coloque o que se repete todo mês, como aluguel, internet e academia.</EmptyState>
      ) : (
        <RowList>
          {items.data.map((item) => {
            const owner = item.scope === 'shared' ? COUPLE : (memberById(members, item.owner_id) ?? COUPLE);
            return (
              <Row
                key={item.id}
                leading={<Avatar person={owner} />}
                title={item.description}
                subtitle={[`dia ${item.day_of_month}`, item.categories?.name, PAYMENT_LABEL[item.payment_method]]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={<Money cents={item.amount_cents} tone="neutral" />}
              />
            );
          })}
        </RowList>
      )}
    </div>
  );
}
