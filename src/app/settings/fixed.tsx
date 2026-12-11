import { PlusIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { RecurringSheet } from '@/components/recurring-sheet';
import { Avatar, Button, Card, EmptyState, Money, Row, Screen, Section, Text } from '@/components/ui';
import { useHousehold, type Member } from '@/hooks/use-household';
import { useCategories } from '@/hooks/use-month-data';
import { useRecurringItems, type RecurringItem } from '@/hooks/use-recurring';
import { PAYMENT_LABELS } from '@/lib/labels';
import { colors, space } from '@/theme';

export default function FixedScreen() {
  const items = useRecurringItems();
  const categories = useCategories();
  const { me, partner, couple } = useHousehold();
  const [sheet, setSheet] = useState<{ open: boolean; item: RecurringItem | null; key: number }>({
    open: false,
    item: null,
    key: 0,
  });

  const open = (item: RecurringItem | null) => setSheet((s) => ({ open: true, item, key: s.key + 1 }));
  const close = () => setSheet((s) => ({ ...s, open: false }));

  const whoseOf = (item: RecurringItem): Member =>
    item.scope === 'shared' ? couple : item.owner_id === me.id ? me : (partner ?? couple);
  const categoryName = (id: string | null) => categories.data?.find((c) => c.id === id)?.name;

  const active = (items.data ?? []).filter((i) => i.is_active);
  const paused = (items.data ?? []).filter((i) => !i.is_active);

  const renderList = (list: RecurringItem[]) => (
    <Card flush>
      {list.map((item, index) => {
        const who = whoseOf(item);
        return (
          <Row
            key={item.id}
            last={index === list.length - 1}
            leading={<Avatar name={who.name} color={who.color} />}
            title={item.description}
            subtitle={[`Todo dia ${item.day_of_month}`, PAYMENT_LABELS[item.payment_method], categoryName(item.category_id)]
              .filter(Boolean)
              .join(' · ')}
            trailing={<Money cents={-item.amount_cents} tone="neutral" />}
            onPress={() => open(item)}
            accessibilityLabel={`Editar ${item.description}`}
          />
        );
      })}
    </Card>
  );

  return (
    <Screen>
      <Button
        title="Novo fixo"
        icon={<PlusIcon size={18} color={colors.paper} />}
        onPress={() => open(null)}
      />

      {items.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : items.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void items.refetch()}>
          Não deu para carregar os fixos. Confira a conexão.
        </EmptyState>
      ) : items.data.length === 0 ? (
        <EmptyState>
          Nenhum fixo cadastrado. Aluguel, internet e assinaturas entram aqui uma vez e viram previsto todo mês.
        </EmptyState>
      ) : (
        <>
          {active.length > 0 ? (
            <Section title="Ativos">
              {renderList(active)}
              <Text variant="caption" color="inkSoft">
                Cada fixo vira previsto no mês na primeira vez que o mês é aberto. Ao pagar, dê baixa no Início.
              </Text>
            </Section>
          ) : null}
          {paused.length > 0 ? <Section title="Pausados">{renderList(paused)}</Section> : null}
        </>
      )}

      <RecurringSheet open={sheet.open} item={sheet.item} formKey={sheet.key} onClose={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
});
