import { router } from 'expo-router';
import { CaretLeftIcon, CaretRightIcon, PlusIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, BottomSheet, Button, EmptyState, Header, Segmented, Text } from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import { formatMonth, monthStatus } from '@/lib/month';
import { usePeriod, type ViewMode } from '@/providers/period-provider';
import { colors, radius, space } from '@/theme';

/** Header fixo das abas: nome do app, Lançar, avatar (Ajustes), mês e visão. */
export function AppHeader() {
  const { month, previousMonth, nextMonth, view, setView } = usePeriod();
  const { me, partner, couple } = useHousehold();
  const [launching, setLaunching] = useState(false);
  const status = monthStatus(month);

  return (
    <>
      <Header
        title="nosso bolso"
        right={
          <>
            <Button
              title="Lançar"
              size="small"
              icon={<PlusIcon size={16} color={colors.paper} />}
              onPress={() => setLaunching(true)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajustes"
              hitSlop={8}
              onPress={() => router.push('/settings')}>
              <Avatar name={me.name} color={me.color} size={32} />
            </Pressable>
          </>
        }>
        <View style={styles.month}>
          <Text variant="label" style={styles.monthLabel}>
            {formatMonth(month)}
            <Text variant="label" color={status === 'fechado' ? 'inkSoft' : 'forest'}>
              {` · ${status}`}
            </Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            hitSlop={8}
            onPress={previousMonth}
            style={styles.caret}>
            <CaretLeftIcon size={18} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            hitSlop={8}
            onPress={nextMonth}
            style={styles.caret}>
            <CaretRightIcon size={18} color={colors.ink} />
          </Pressable>
        </View>

        <Segmented<ViewMode>
          accessibilityLabel="De quem são os números"
          value={view}
          onChange={setView}
          options={[
            { value: 'me', label: me.name, leading: <Avatar name={me.name} color={me.color} size={20} /> },
            // Enquanto a outra pessoa não entrou na casa, a visão dela não aparece.
            ...(partner
              ? [
                  {
                    value: 'partner' as const,
                    label: partner.name,
                    leading: <Avatar name={partner.name} color={partner.color} size={20} />,
                  },
                ]
              : []),
            { value: 'couple', label: couple.name, leading: <Avatar name={couple.name} color={couple.color} size={20} /> },
          ]}
        />
      </Header>

      <BottomSheet open={launching} onClose={() => setLaunching(false)} title="Novo lançamento">
        <EmptyState>
          O formulário de lançamento vem na próxima etapa: valor, categoria, quem pagou e se já saiu da conta.
        </EmptyState>
        <Button variant="secondary" title="Fechar" onPress={() => setLaunching(false)} />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  monthLabel: { flex: 1 },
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
});
