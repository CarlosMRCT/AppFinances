import { PlusIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  GoalProgress,
  SavingsBoxSheet,
  SavingsHistorySheet,
  SavingsMoveSheet,
  type MoveRequest,
} from '@/components/savings-sheets';
import { Avatar, Button, Card, EmptyState, Money, Screen, Section, Text } from '@/components/ui';
import { useHousehold, type Member } from '@/hooks/use-household';
import { useSavingsOverview, type SavingsBox } from '@/hooks/use-savings';
import { formatBRL } from '@/lib/money';
import { colors, space } from '@/theme';

/** Ajustes > Caixinha. Saldos e metas vêm de savings_overview: a tela não soma nada. */
export default function SavingsScreen() {
  const overview = useSavingsOverview();
  const { me, partner } = useHousehold();
  const [boxSheet, setBoxSheet] = useState<{ open: boolean; box: SavingsBox | null; key: number }>({
    open: false,
    box: null,
    key: 0,
  });
  const [move, setMove] = useState<{ request: MoveRequest | null; key: number }>({ request: null, key: 0 });
  const [historyBoxId, setHistoryBoxId] = useState<string | null>(null);

  const boxes = overview.data?.boxes ?? [];
  // Sempre a versão mais nova da caixinha aberta no histórico (saldo muda depois de guardar).
  const historyBox = boxes.find((b) => b.id === historyBoxId) ?? null;

  const openBox = (box: SavingsBox | null) => setBoxSheet((s) => ({ open: true, box, key: s.key + 1 }));
  const openMove = (request: MoveRequest) => setMove((s) => ({ request, key: s.key + 1 }));
  const ownerOf = (box: SavingsBox): Member => (box.owner_id === partner?.id ? partner : me);

  return (
    <Screen>
      {overview.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : overview.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void overview.refetch()}>
          Não deu para carregar a caixinha. Confira a conexão.
        </EmptyState>
      ) : (
        <>
          <View style={styles.total}>
            <Text variant="label" color="inkSoft">
              Guardado no total
            </Text>
            <Money cents={overview.data.total_cents} size="display" tone="neutral" style={styles.leftAligned} />
            {overview.data.unassigned_cents !== 0 ? (
              <Text variant="caption" color="inkSoft" style={styles.tabular}>
                {`${formatBRL(overview.data.unassigned_cents)} lançados sem caixinha definida.`}
              </Text>
            ) : null}
          </View>

          {boxes.length > 0 ? (
            <View style={styles.actions}>
              <Button style={styles.flex} title="Guardar" onPress={() => openMove({ direction: 'in', boxId: null })} />
              <Button
                style={styles.flex}
                variant="secondary"
                title="Resgatar"
                disabled={!boxes.some((b) => b.balance_cents > 0)}
                onPress={() => openMove({ direction: 'out', boxId: null })}
              />
            </View>
          ) : null}

          <Section
            title="Caixinhas"
            right={
              <Button
                variant="text"
                title="Nova"
                icon={<PlusIcon size={16} color={colors.forest} />}
                onPress={() => openBox(null)}
              />
            }>
            {boxes.length === 0 ? (
              <EmptyState actionLabel="Criar caixinha" onAction={() => openBox(null)}>
                Nenhuma caixinha ainda. Crie uma com o nome do banco e, se quiser, uma meta.
              </EmptyState>
            ) : (
              <Card flush>
                {boxes.map((box, index) => {
                  const owner = ownerOf(box);
                  return (
                    <Pressable
                      key={box.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${box.name}, saldo ${formatBRL(box.balance_cents)}. Abrir histórico`}
                      onPress={() => setHistoryBoxId(box.id)}
                      style={({ pressed }) => [
                        styles.box,
                        index < boxes.length - 1 && styles.divider,
                        pressed && styles.pressed,
                      ]}>
                      <View style={styles.boxHead}>
                        {partner ? <Avatar name={owner.name} color={owner.color} /> : null}
                        <View style={styles.flex}>
                          <Text numberOfLines={1}>{box.name}</Text>
                          {box.institution ? (
                            <Text variant="caption" color="inkSoft" numberOfLines={1}>
                              {box.institution}
                            </Text>
                          ) : null}
                        </View>
                        <Money cents={box.balance_cents} tone="neutral" />
                      </View>
                      <GoalProgress box={box} />
                    </Pressable>
                  );
                })}
              </Card>
            )}
            <Text variant="caption" color="inkSoft">
              Guardar conta como saída do mês. Resgatar volta como entrada, na categoria Resgate.
            </Text>
          </Section>
        </>
      )}

      <SavingsBoxSheet
        open={boxSheet.open}
        box={boxSheet.box}
        formKey={boxSheet.key}
        onClose={() => setBoxSheet((s) => ({ ...s, open: false }))}
      />
      <SavingsMoveSheet
        request={move.request}
        boxes={boxes}
        formKey={move.key}
        onClose={() => setMove((s) => ({ ...s, request: null }))}
      />
      <SavingsHistorySheet
        box={historyBox}
        onClose={() => setHistoryBoxId(null)}
        onMove={openMove}
        onEdit={openBox}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  total: { gap: space[1] },
  leftAligned: { textAlign: 'left' },
  tabular: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  box: { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pressed: { backgroundColor: colors.sand },
});
