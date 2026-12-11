import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CaretLeftIcon, CaretRightIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, Screen, Segmented, Text, useToast } from '@/components/ui';
import { useHousehold, useViewMember } from '@/hooks/use-household';
import { monthDataKeys, useCategories } from '@/hooks/use-month-data';
import { formatBRL } from '@/lib/money';
import { addMonths, formatMonth, type MonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import { usePeriod, type ViewMode } from '@/providers/period-provider';
import { colors, radius, space, type } from '@/theme';

/** Valores esperados por categoria, gravados (o gasto vem dos lançamentos, não daqui). */
function useBudgetValues(month: MonthKey, owner: string | null) {
  return useQuery({
    queryKey: ['budget-values', month, owner],
    queryFn: async (): Promise<Record<string, number>> => {
      let query = supabase.from('budgets').select('category_id, expected_cents').eq('month', month);
      query = owner ? query.eq('owner_id', owner) : query.is('owner_id', null);
      const { data, error } = await query;
      if (error) throw error;
      return Object.fromEntries(data.map((b) => [b.category_id, b.expected_cents]));
    },
  });
}

export default function BudgetSettingsScreen() {
  const period = usePeriod();
  const { me, partner, couple } = useHousehold();
  const [month, setMonth] = useState(period.month);
  const [view, setView] = useState<ViewMode>(period.view);
  const owner = useViewMember(view);
  const categories = useCategories();
  const values = useBudgetValues(month, owner.id);
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['budget-values', month, owner.id] }),
      queryClient.invalidateQueries({ queryKey: monthDataKeys.all }),
    ]);

  const setBudget = useMutation({
    mutationFn: async ({ categoryId, cents }: { categoryId: string; cents: number }) => {
      const { error } = await supabase.rpc('set_budget', {
        p_month: month,
        p_owner: owner.id,
        p_category_id: categoryId,
        p_expected_cents: cents,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: () => toast.show('Não foi possível salvar o valor'),
  });

  const copyPrevious = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('copy_budgets_from_previous_month', {
        p_month: month,
        p_owner: owner.id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (copied) => {
      await invalidate();
      toast.show(copied === 0 ? `Nada para copiar de ${formatMonth(addMonths(month, -1))}` : 'Copiado do mês anterior');
    },
    onError: () => toast.show('Não foi possível copiar'),
  });

  const confirmCopy = () =>
    Alert.alert(
      'Copiar do mês anterior',
      `Os valores de ${formatMonth(addMonths(month, -1))} substituem os de ${formatMonth(month)} (${owner.name}).`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Copiar', onPress: () => copyPrevious.mutate() },
      ],
    );

  const expenseCategories = (categories.data ?? []).filter((c) => c.kind === 'expense');

  return (
    <Screen>
      <View style={styles.month}>
        <Text variant="label" style={styles.flex}>
          {formatMonth(month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          hitSlop={8}
          onPress={() => setMonth(addMonths(month, -1))}
          style={styles.caret}>
          <CaretLeftIcon size={18} color={colors.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          hitSlop={8}
          onPress={() => setMonth(addMonths(month, 1))}
          style={styles.caret}>
          <CaretRightIcon size={18} color={colors.ink} />
        </Pressable>
      </View>

      <Segmented<ViewMode>
        accessibilityLabel="Orçamento de quem"
        value={view}
        onChange={setView}
        options={[
          { value: 'me', label: me.name, leading: <Avatar name={me.name} color={me.color} size={20} /> },
          ...(partner
            ? [
                {
                  value: 'partner' as const,
                  label: partner.name,
                  leading: <Avatar name={partner.name} color={partner.color} size={20} />,
                },
              ]
            : []),
          {
            value: 'couple',
            label: couple.name,
            leading: <Avatar name={couple.name} color={couple.color} size={20} />,
          },
        ]}
      />

      <Text color="inkSoft">Quanto esperam gastar em cada categoria. Deixe em branco ou zero para não ter limite.</Text>

      <Button
        variant="secondary"
        title="Copiar do mês anterior"
        loading={copyPrevious.isPending}
        onPress={confirmCopy}
      />

      {categories.isPending || values.isPending ? (
        <ActivityIndicator color={colors.forest} />
      ) : categories.isError || values.isError ? (
        <EmptyState
          actionLabel="Tentar de novo"
          onAction={() => {
            void categories.refetch();
            void values.refetch();
          }}>
          Não deu para carregar o orçamento.
        </EmptyState>
      ) : (
        <Card flush>
          {expenseCategories.map((category, index) => (
            <BudgetInputRow
              key={`${category.id}-${month}-${owner.id ?? 'casal'}-${values.data[category.id] ?? 0}`}
              name={category.name}
              cents={values.data[category.id] ?? 0}
              last={index === expenseCategories.length - 1}
              onCommit={(cents) => {
                if (cents !== (values.data[category.id] ?? 0)) setBudget.mutate({ categoryId: category.id, cents });
              }}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}

/** Linha da categoria com valor em centavos (estilo caixa eletrônico). Grava ao sair do campo. */
function BudgetInputRow({
  name,
  cents,
  last,
  onCommit,
}: {
  name: string;
  cents: number;
  last: boolean;
  onCommit: (cents: number) => void;
}) {
  // O valor salvo entra na key da linha: quando muda (ex.: copiar do mês anterior), a linha recomeça.
  const [value, setValue] = useState(cents);
  const display = value === 0 ? '' : formatBRL(value);

  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text style={styles.flex} numberOfLines={1}>
        {name}
      </Text>
      <TextInput
        accessibilityLabel={`Esperado para ${name}`}
        keyboardType="number-pad"
        placeholder="sem limite"
        placeholderTextColor={colors.inkSoft}
        selectionColor={colors.forest}
        value={display}
        selection={{ start: display.length, end: display.length }}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
          setValue(digits === '' ? 0 : Number(digits));
        }}
        onBlur={() => onCommit(value)}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  month: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  caret: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 56,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  input: {
    ...type.money,
    color: colors.ink,
    width: 136,
    minHeight: 40,
    paddingHorizontal: space[3],
    textAlign: 'right',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
});
