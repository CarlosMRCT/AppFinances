import { router } from 'expo-router';
import { CaretRightIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Money,
  MoneyInput,
  ProgressBar,
  Row,
  Screen,
  Section,
  Stamp,
  Text,
  useToast,
} from '@/components/ui';
import { COUPLE, useHousehold, useViewMember, type Member } from '@/hooks/use-household';
import {
  fetchTransaction,
  useCategoryBudget,
  useDeleteTransaction,
  useHomeSummary,
  useMonthMovements,
  useUpdateTransaction,
  type CategoryBudgetLine,
  type HomeSummary,
  type Movement,
  type MovementFilter,
} from '@/hooks/use-month-data';
import { hapticConfirm } from '@/lib/haptics';
import { PAYMENT_LABELS } from '@/lib/labels';
import { formatBRL } from '@/lib/money';
import { useSavingsOverview } from '@/hooks/use-savings';
import {
  addDays,
  currentMonth,
  formatDateBR,
  formatDayLong,
  formatMonth,
  lastDayOfMonth,
  monthNameLower,
  todaySaoPaulo,
  type MonthKey,
} from '@/lib/month';
import { budgetTone, formatPercent, spentTone } from '@/lib/semaphore';
import { TransactionAttachments } from '@/components/attachments';
import { ReconciliationSheet } from '@/components/reconciliation-sheet';
import { SavingsMoveSheet, type MoveRequest } from '@/components/savings-sheets';
import type { LaunchPayload } from '@/components/transaction-sheet';
import { useLaunch } from '@/providers/launch-provider';
import { usePeriod } from '@/providers/period-provider';
import { colors, space } from '@/theme';

/**
 * Início. Todos os números vêm das RPCs home_summary, month_movements e category_budget:
 * a tela não soma nada, só mostra.
 */
export default function HomeScreen() {
  const { month, view } = usePeriod();
  const person = useViewMember(view);
  const summary = useHomeSummary(month, person.id);

  return (
    <Screen>
      {summary.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : summary.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void summary.refetch()}>
          Não deu para carregar o resumo do mês. Confira a conexão.
        </EmptyState>
      ) : (
        <>
          <FreeToSpendCard summary={summary.data} person={person} month={month} />
          <QuickBlocks summary={summary.data} />
          <LeftoverSuggestion summary={summary.data} person={person} month={month} />
        </>
      )}
      <Movements personId={person.id} showAvatars={person.id === null} />
      <CategoryBudget personId={person.id} />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Card principal
// ---------------------------------------------------------------------------

function FreeToSpendCard({ summary, person, month }: { summary: HomeSummary; person: Member; month: MonthKey }) {
  const [reconciliationOpen, setReconciliationOpen] = useState(false);
  const { spent_bp: spentBp, committed_bp: committedBp } = summary;
  const reconciliation = summary.reconciliation;

  return (
    <Card flush>
      <View style={styles.mainCard}>
        <View style={styles.cardHead}>
          <Text variant="label" color="inkSoft" style={styles.flex}>
            {`Livre para gastar · ${person.name}`}
          </Text>
          {/* Selo da conferência de quem está logado (diferença zero com o banco). */}
          {reconciliation.checked ? <Stamp label="Conferido" /> : null}
        </View>
        <Money cents={summary.free_cents} size="display" tone="neutral" style={styles.leftAligned} />

        {spentBp !== null && committedBp !== null ? (
          <View style={styles.barBlock}>
            <ProgressBar
              valueBp={spentBp}
              committedBp={committedBp}
              tone={spentTone(spentBp)}
              accessibilityLabel={`Já gasto ${formatPercent(spentBp)}, comprometido ${formatPercent(committedBp)}`}
            />
            <View style={styles.legend}>
              <Text variant="caption" color="inkSoft" style={styles.flex}>
                {`Já gasto ${formatPercent(spentBp)} · comprometido ${formatPercent(committedBp)}`}
              </Text>
              <Text variant="caption" color="inkSoft" style={styles.tabular}>
                {`Base ${formatBRL(summary.base_cents)}`}
              </Text>
            </View>
          </View>
        ) : (
          <Text variant="caption" color="inkSoft">
            {`Sem entradas lançadas no mês ainda: base ${formatBRL(summary.base_cents)}. Lance o salário para ver quanto já foi.`}
          </Text>
        )}
      </View>

      <Row
        last
        title="Conferência com o banco"
        subtitle={
          reconciliation.checked
            ? 'Tudo certo com o banco'
            : reconciliation.informed && reconciliation.difference_cents !== null
              ? `Diferença de ${formatBRL(Math.abs(reconciliation.difference_cents))} com o banco`
              : 'Ainda não conferido neste mês'
        }
        trailing={<CaretRightIcon size={16} color={colors.inkSoft} />}
        onPress={() => setReconciliationOpen(true)}
      />

      <ReconciliationSheet open={reconciliationOpen} month={month} onClose={() => setReconciliationOpen(false)} />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Caixinha, Acerto do casal, Fixos do mês
// ---------------------------------------------------------------------------

function QuickBlocks({ summary }: { summary: HomeSummary }) {
  const { me, partner } = useHousehold();
  const [fixedOpen, setFixedOpen] = useState(false);
  const { savings, settlement, fixed } = summary;

  const nameOf = (id: string | null) => (id === me.id ? me.name : id === partner?.id ? partner.name : '?');
  const savingsDetail =
    savings.box_count === 0 ? 'Nenhuma caixinha' : (savings.institution ?? `${savings.box_count} caixinhas`);

  return (
    <View style={styles.blocks}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Caixinha, ${formatBRL(savings.balance_cents)}. Abrir caixinha`}
        onPress={() => router.push('/settings/savings')}
        style={({ pressed }) => [styles.blockPressable, pressed && styles.pressed]}>
        <Card tone="sand" style={styles.block}>
          <Text variant="label" color="inkSoft">
            Caixinha
          </Text>
          <Text variant="money" numberOfLines={1} adjustsFontSizeToFit style={styles.blockValue}>
            {formatBRL(savings.balance_cents)}
          </Text>
          <Text variant="caption" color="inkSoft" numberOfLines={1}>
            {savingsDetail}
          </Text>
        </Card>
      </Pressable>

      <Card tone="sand" style={styles.block}>
        <Text variant="label" color="inkSoft">
          Acerto do casal
        </Text>
        {settlement.amount_cents > 0 && settlement.debtor_id && settlement.creditor_id ? (
          <Text variant="caption" style={styles.tabular}>
            {`${nameOf(settlement.debtor_id)} deve ${formatBRL(settlement.amount_cents)} à ${nameOf(settlement.creditor_id)}`}
          </Text>
        ) : (
          <Text variant="caption">Tudo acertado</Text>
        )}
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fixos do mês, abrir lista"
        onPress={() => setFixedOpen(true)}
        style={({ pressed }) => [styles.blockPressable, pressed && styles.pressed]}>
        <Card tone="sand" style={styles.block}>
          <Text variant="label" color="inkSoft">
            Fixos do mês
          </Text>
          <Text variant="money" numberOfLines={1} adjustsFontSizeToFit style={styles.blockValue}>
            {formatBRL(fixed.total_cents)}
          </Text>
          <Text variant="caption" color="inkSoft" numberOfLines={2}>
            {fixed.count === 0
              ? 'Nenhum fixo'
              : fixed.items
                  .slice(0, 3)
                  .map((item) => item.description)
                  .join(', ')}
          </Text>
        </Card>
      </Pressable>

      <BottomSheet open={fixedOpen} onClose={() => setFixedOpen(false)} title="Fixos do mês" scrollable>
        {fixed.count === 0 ? (
          <EmptyState
            actionLabel="Cadastrar fixos"
            onAction={() => {
              setFixedOpen(false);
              router.push('/settings/fixed');
            }}>
            Nenhum fixo cadastrado. Aluguel, internet e assinaturas entram aqui uma vez e valem todo mês.
          </EmptyState>
        ) : (
          <Card flush>
            {fixed.items.map((item, index) => (
              <Row
                key={item.id}
                last={index === fixed.items.length - 1}
                title={item.description}
                subtitle={`Todo dia ${item.day_of_month}`}
                trailing={<Money cents={-item.amount_cents} tone="neutral" />}
              />
            ))}
            <View style={styles.totalRow}>
              <Text variant="label">Total</Text>
              <Money cents={-fixed.total_cents} tone="neutral" />
            </View>
          </Card>
        )}
      </BottomSheet>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Fim do mês: "Sobrou R$ X. Guardar na caixinha?"
// ---------------------------------------------------------------------------

/** Dias antes do fim do mês em que a sugestão começa a aparecer. */
const LEFTOVER_DAYS_BEFORE_END = 4;

/** Meses em que a pessoa tocou em "Agora não" (vale até fechar o app). */
const dismissedLeftover = new Set<MonthKey>();

function isMonthEnding(month: MonthKey): boolean {
  const today = currentMonth();
  if (month < today) return true;
  if (month > today) return false;
  return todaySaoPaulo() >= addDays(lastDayOfMonth(month), -LEFTOVER_DAYS_BEFORE_END);
}

/**
 * Só na visão da própria pessoa: a caixinha é de alguém. Ao guardar, o savings_in
 * entra no mês da sobra, o livre para gastar vai a zero e a sugestão some sozinha.
 */
function LeftoverSuggestion({ summary, person, month }: { summary: HomeSummary; person: Member; month: MonthKey }) {
  const { me } = useHousehold();
  const overview = useSavingsOverview();
  const [dismissed, setDismissed] = useState(() => dismissedLeftover.has(month));
  const [move, setMove] = useState<{ request: MoveRequest | null; key: number }>({ request: null, key: 0 });

  const myBoxes = (overview.data?.boxes ?? []).filter((b) => b.owner_id === me.id);
  const visible =
    person.id !== null && person.id === me.id && summary.free_cents > 0 && isMonthEnding(month) && !dismissed;

  const openMove = () =>
    setMove((s) => ({
      request: {
        direction: 'in',
        boxId: myBoxes.length === 1 ? myBoxes[0].id : null,
        amountCents: summary.free_cents,
        competenceMonth: month,
      },
      key: s.key + 1,
    }));

  return (
    <>
      {visible && !overview.isPending ? (
        <Card style={styles.leftover}>
          <Text>{`Sobrou ${formatBRL(summary.free_cents)} em ${monthNameLower(month)}. Guardar na caixinha?`}</Text>
          <View style={styles.inlineActions}>
            {myBoxes.length > 0 ? (
              <Button size="small" title="Guardar" onPress={openMove} />
            ) : (
              <Button size="small" title="Criar caixinha" onPress={() => router.push('/settings/savings')} />
            )}
            <Button
              variant="text"
              title="Agora não"
              onPress={() => {
                dismissedLeftover.add(month);
                setDismissed(true);
              }}
            />
          </View>
        </Card>
      ) : null}
      {/* Fica montado fora do card: depois de guardar, a sugestão some e o sheet fecha sozinho. */}
      <SavingsMoveSheet
        request={move.request}
        boxes={myBoxes}
        formKey={move.key}
        onClose={() => setMove((s) => ({ ...s, request: null }))}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Movimentações
// ---------------------------------------------------------------------------

const FILTERS: { value: MovementFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'planned', label: 'Previstos' },
  { value: 'done', label: 'Realizados' },
];

type DayGroup = { date: string; totalCents: number; items: Movement[] };

/** Agrupa linhas já ordenadas por dia. O total do dia vem pronto do banco (day_total_cents). */
function groupByDay(rows: Movement[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === row.date) last.items.push(row);
    else groups.push({ date: row.date, totalCents: row.day_total_cents, items: [row] });
  }
  return groups;
}

function Movements({ personId, showAvatars }: { personId: string | null; showAvatars: boolean }) {
  const { month } = usePeriod();
  const [filter, setFilter] = useState<MovementFilter>('all');
  const movements = useMonthMovements(month, personId, filter);
  const [settling, setSettling] = useState<Movement | null>(null);
  const [acting, setActing] = useState<Movement | null>(null);
  // Os sheets são renderizados num portal na raiz, fora do LaunchProvider: a função vai por prop.
  const { openLaunch } = useLaunch();
  const monthName = formatMonth(month).split(' ')[0].toLocaleLowerCase('pt-BR');

  const emptyText =
    filter === 'planned'
      ? `Nada previsto para ${monthName}. Contas que ainda vão sair entram como "previsto".`
      : filter === 'done'
        ? `Nada realizado em ${monthName} ainda.`
        : `Nada lançado em ${monthName}. Comece pelo salário e pelos fixos: o resumo se ajusta a cada lançamento.`;

  return (
    <Section title="Movimentações">
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
        ))}
      </View>

      {movements.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : movements.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void movements.refetch()}>
          Não deu para carregar as movimentações.
        </EmptyState>
      ) : movements.data.length === 0 ? (
        <EmptyState>{emptyText}</EmptyState>
      ) : (
        groupByDay(movements.data).map((group) => (
          <View key={group.date} style={styles.day}>
            <View style={styles.dayHead}>
              <Text variant="label" color="inkSoft" style={styles.flex}>
                {formatDayLong(group.date)}
              </Text>
              <Money cents={group.totalCents} size="small" tone="neutral" />
            </View>
            <Card flush>
              {group.items.map((item, index) => (
                <MovementRow
                  key={item.id}
                  item={item}
                  showAvatar={showAvatars}
                  last={index === group.items.length - 1}
                  onPress={() => (item.status === 'planned' ? setSettling(item) : setActing(item))}
                />
              ))}
            </Card>
          </View>
        ))
      )}

      <SettleSheet movement={settling} onClose={() => setSettling(null)} onOpenLaunch={openLaunch} />
      <ActionsSheet movement={acting} onClose={() => setActing(null)} onOpenLaunch={openLaunch} />
    </Section>
  );
}

function MovementRow({
  item,
  showAvatar,
  last,
  onPress,
}: {
  item: Movement;
  showAvatar: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { me, partner } = useHousehold();
  const owner: Member = item.scope === 'shared' ? COUPLE : item.owner_id === partner?.id ? partner : me;
  const planned = item.status === 'planned';
  const isIn = item.signed_cents > 0;

  const savingsLabel =
    item.kind === 'savings_in' ? 'Guardado na caixinha' : item.kind === 'savings_out' ? 'Resgate da caixinha' : null;
  const subtitle = [
    savingsLabel ?? item.category_name,
    savingsLabel ? null : PAYMENT_LABELS[item.payment_method],
    item.share_cents !== item.amount_cents ? `parte de ${formatBRL(item.amount_cents)}` : null,
    item.is_refund ? 'reembolso' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Row
      last={last}
      title={item.description}
      subtitle={subtitle}
      leading={showAvatar ? <Avatar name={owner.name} color={owner.color} size={24} /> : undefined}
      accessibilityLabel={`${item.description}, ${formatBRL(item.signed_cents)}${planned ? ', previsto' : ''}`}
      onPress={onPress}
      trailing={
        <View style={styles.amount}>
          <Money cents={item.signed_cents} tone={planned ? 'expected' : isIn ? 'auto' : 'neutral'} showPlus={isIn} />
          {planned ? (
            <Text variant="caption" color="ochre">
              previsto
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

/** Previsto: "Aconteceu?" com o valor editável e Dar baixa. */
type OpenLaunch = (payload: LaunchPayload) => void;

function SettleSheet({
  movement,
  onClose,
  onOpenLaunch,
}: {
  movement: Movement | null;
  onClose: () => void;
  onOpenLaunch: OpenLaunch;
}) {
  return (
    <BottomSheet open={!!movement} onClose={onClose} title="Aconteceu?">
      {movement ? (
        <SettleForm key={movement.id} movement={movement} onDone={onClose} onOpenLaunch={onOpenLaunch} />
      ) : null}
    </BottomSheet>
  );
}

function SettleForm({
  movement,
  onDone,
  onOpenLaunch,
}: {
  movement: Movement;
  onDone: () => void;
  onOpenLaunch: OpenLaunch;
}) {
  const [amount, setAmount] = useState(movement.amount_cents);
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const settle = async () => {
    if (amount <= 0) {
      setError('Informe o valor.');
      return;
    }
    try {
      await update.mutateAsync({ id: movement.id, values: { status: 'done', amount_cents: amount } });
    } catch {
      setError('Não foi possível dar baixa. Tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show('Baixa feita');
    onDone();
  };

  return (
    <View style={styles.sheetBody}>
      <Text color="inkSoft">{`${movement.description} · previsto para ${formatDateBR(movement.date)}`}</Text>
      <MoneyInput inSheet label="Valor que saiu de fato" value={amount} onChange={setAmount} />
      {error ? <Text color="terracotta">{error}</Text> : null}
      <Button title="Dar baixa" loading={update.isPending} onPress={() => void settle()} />
      <View style={styles.inlineActions}>
        <Button
          variant="text"
          title="Editar"
          onPress={async () => {
            onDone();
            onOpenLaunch({ mode: 'edit', transaction: await fetchTransaction(movement.id) });
          }}
        />
        <Button
          variant="text"
          title="Excluir"
          onPress={() => confirmDelete(movement, () => remove.mutateAsync(movement.id), onDone, toast.show)}
        />
      </View>
    </View>
  );
}

/** Realizado: editar, duplicar, excluir. */
function ActionsSheet({
  movement,
  onClose,
  onOpenLaunch,
}: {
  movement: Movement | null;
  onClose: () => void;
  onOpenLaunch: OpenLaunch;
}) {
  const remove = useDeleteTransaction();
  const toast = useToast();
  const { householdId, me } = useHousehold();
  const [loadingAction, setLoadingAction] = useState<'edit' | 'duplicate' | null>(null);

  const open = async (mode: 'edit' | 'duplicate') => {
    if (!movement) return;
    setLoadingAction(mode);
    try {
      const transaction = await fetchTransaction(movement.id);
      onClose();
      onOpenLaunch({ mode, transaction });
    } catch {
      toast.show('Não deu para abrir o lançamento');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <BottomSheet open={!!movement} onClose={onClose} title={movement?.description ?? ''} scrollable>
      {movement ? (
        <View style={styles.sheetBody}>
          <Text color="inkSoft">{`${formatDateBR(movement.date)} · ${formatBRL(movement.amount_cents)}`}</Text>
          {householdId && me.id ? (
            <TransactionAttachments transactionId={movement.id} householdId={householdId} ownerId={me.id} />
          ) : null}
          <Button
            variant="secondary"
            title="Editar"
            loading={loadingAction === 'edit'}
            onPress={() => void open('edit')}
          />
          <Button
            variant="secondary"
            title="Duplicar"
            loading={loadingAction === 'duplicate'}
            onPress={() => void open('duplicate')}
          />
          <Button
            variant="text"
            title="Excluir"
            onPress={() => confirmDelete(movement, () => remove.mutateAsync(movement.id), onClose, toast.show)}
          />
        </View>
      ) : null}
    </BottomSheet>
  );
}

function confirmDelete(
  movement: Movement,
  remove: () => Promise<unknown>,
  onDone: () => void,
  showToast: (message: string) => void,
) {
  Alert.alert('Excluir lançamento', `Excluir "${movement.description}"? Os totais do mês se ajustam.`, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Excluir',
      style: 'destructive',
      onPress: async () => {
        try {
          await remove();
          onDone();
          showToast('Excluído');
        } catch {
          showToast('Não foi possível excluir');
        }
      },
    },
  ]);
}

// ---------------------------------------------------------------------------
// Por categoria
// ---------------------------------------------------------------------------

function CategoryBudget({ personId }: { personId: string | null }) {
  const { month } = usePeriod();
  const budget = useCategoryBudget(month, personId);

  return (
    <Section
      title="Por categoria"
      right={<Button variant="text" title="Editar" onPress={() => router.push('/settings/budget')} />}>
      {budget.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : budget.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void budget.refetch()}>
          Não deu para carregar o orçamento.
        </EmptyState>
      ) : budget.data.length === 0 ? (
        <EmptyState actionLabel="Definir orçamento" onAction={() => router.push('/settings/budget')}>
          Sem gastos nem orçamento neste mês. Defina quanto esperam gastar por categoria em Ajustes, Orçamento.
        </EmptyState>
      ) : (
        <Card flush>
          {budget.data.map((line, index) => (
            <BudgetRow key={line.category_id ?? 'none'} line={line} last={index === budget.data.length - 1} />
          ))}
        </Card>
      )}
    </Section>
  );
}

function BudgetRow({ line, last }: { line: CategoryBudgetLine; last: boolean }) {
  return (
    <View style={[styles.budgetRow, !last && styles.divider]}>
      <View style={styles.budgetHead}>
        <Text numberOfLines={1} style={styles.flex}>
          {line.category_name}
        </Text>
        <Text variant="caption" color="inkSoft" style={styles.tabular}>
          {line.expected_cents > 0
            ? `${formatBRL(line.spent_cents)} de ${formatBRL(line.expected_cents)}`
            : formatBRL(line.spent_cents)}
        </Text>
      </View>
      {line.spent_bp !== null ? (
        <View style={styles.budgetBar}>
          <View style={styles.flex}>
            <ProgressBar
              valueBp={line.spent_bp}
              tone={budgetTone(line.spent_bp)}
              accessibilityLabel={`${line.category_name}: ${formatPercent(line.spent_bp)} do esperado`}
            />
          </View>
          <Text variant="caption" color={budgetTone(line.spent_bp)} style={styles.percent}>
            {formatPercent(line.spent_bp)}
          </Text>
        </View>
      ) : (
        <Text variant="caption" color="inkSoft">
          sem limite
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  flex: { flex: 1 },
  leftAligned: { textAlign: 'left' },
  tabular: { fontVariant: ['tabular-nums'] },
  mainCard: { padding: space[4], gap: space[2], borderBottomWidth: 1, borderBottomColor: colors.line },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  leftover: { gap: space[3] },
  barBlock: { gap: space[2], marginTop: space[2] },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  blocks: { flexDirection: 'row', gap: space[2], alignItems: 'stretch' },
  block: { flex: 1, padding: space[3], gap: space[1] },
  blockValue: { fontSize: 14, lineHeight: 20 },
  blockPressable: { flex: 1 },
  pressed: { opacity: 0.7 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.sand,
  },
  chips: { flexDirection: 'row', gap: space[2] },
  day: { gap: space[2] },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  amount: { alignItems: 'flex-end' },
  sheetBody: { gap: space[3] },
  inlineActions: { flexDirection: 'row', gap: space[6] },
  budgetRow: { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] },
  budgetHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  budgetBar: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  percent: { minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
});
