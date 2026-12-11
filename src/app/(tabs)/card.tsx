import { PlusIcon, ShareNetworkIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { CardSettingsSheet, PurchaseSheet } from '@/components/card-sheets';
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Money,
  ProgressBar,
  Row,
  Screen,
  Section,
  Text,
  useToast,
} from '@/components/ui';
import {
  cardErrorMessage,
  nextResponsible,
  useCardOverview,
  useCards,
  useCoupleSettlement,
  useDeletePurchase,
  useRegisterThirdPartyPayment,
  useSetResponsible,
  useSettleCouple,
  useThirdParties,
  type BillItem,
  type CardOverview,
  type CreditCard,
  type Responsible,
  type ThirdPartyShare,
} from '@/hooks/use-card';
import { useHousehold, useHouseholdProfiles, useViewMember, type Member } from '@/hooks/use-household';
import { chargeMessage } from '@/lib/card';
import { hapticConfirm } from '@/lib/haptics';
import { formatBRL } from '@/lib/money';
import { formatDateBR, formatDayMonth, formatMonthShort, monthNameLower, type MonthKey } from '@/lib/month';
import { formatPercent } from '@/lib/semaphore';
import { usePeriod } from '@/providers/period-provider';
import { colors, fonts, radius, space, type ColorName } from '@/theme';

/**
 * Cartão & Acerto. Números de card_overview e couple_settlement (banco):
 * a tela só mostra e dispara ações.
 */
export default function CardScreen() {
  const { month, view } = usePeriod();
  const viewMember = useViewMember(view);
  const cards = useCards();
  const [pickedCardId, setPickedCardId] = useState<string | null>(null);
  const [cardSheet, setCardSheet] = useState({ open: false, card: null as CreditCard | null, key: 0 });

  const list = cards.data ?? [];
  // Cartão escolhido nos chips; sem escolha, o da pessoa da visão (ou o primeiro).
  const card =
    list.find((c) => c.id === pickedCardId) ??
    list.find((c) => viewMember.id !== null && c.owner_id === viewMember.id) ??
    list[0] ??
    null;

  const openCardSheet = (target: CreditCard | null) =>
    setCardSheet((s) => ({ open: true, card: target, key: s.key + 1 }));

  return (
    <Screen title="Cartão & Acerto">
      {cards.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : cards.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void cards.refetch()}>
          Não deu para carregar os cartões. Confira a conexão.
        </EmptyState>
      ) : !card ? (
        <EmptyState actionLabel="Cadastrar cartão" onAction={() => openCardSheet(null)}>
          Cadastre o cartão de crédito com os dias de fechamento e vencimento para ver a fatura do mês.
        </EmptyState>
      ) : (
        <>
          {list.length > 1 ? (
            <View style={styles.chips}>
              {list.map((c) => (
                <Chip key={c.id} label={c.name} selected={c.id === card.id} onPress={() => setPickedCardId(c.id)} />
              ))}
              <Chip label="Novo cartão" onPress={() => openCardSheet(null)} />
            </View>
          ) : null}
          <CardBill card={card} month={month} onEditCard={() => openCardSheet(card)} />
        </>
      )}

      <CoupleSettlementSection month={month} />

      <CardSettingsSheet
        open={cardSheet.open}
        card={cardSheet.card}
        formKey={cardSheet.key}
        onClose={() => setCardSheet((s) => ({ ...s, open: false }))}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Pessoas da fatura
// ---------------------------------------------------------------------------

/** Mãe (terceiro) em tinta suave: não é da casa, não tem cor de pessoa. */
type Party = { name: string; color: ColorName };

function useBillParties(ownerId: string): { owner: Member; parties: Record<Responsible, Party>; thirdName: string } {
  const { me, partner, couple } = useHousehold();
  const thirdParties = useThirdParties();
  const owner = ownerId === me.id ? me : ownerId === partner?.id ? partner : me;
  const thirdName = thirdParties.data?.[0]?.name ?? 'Mãe';
  return {
    owner,
    thirdName,
    parties: {
      third_party: { name: thirdName, color: 'inkSoft' },
      owner: { name: owner.name, color: owner.color },
      shared: { name: couple.name, color: couple.color },
    },
  };
}

function Dot({ color }: { color: ColorName }) {
  return <View style={[styles.dot, { backgroundColor: colors[color] }]} />;
}

/** Etiqueta do responsável. Tocar alterna Mãe → dono → Casal. */
function ResponsibleTag({ party, onPress, busy }: { party: Party; onPress: () => void; busy: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Responsável: ${party.name}. Tocar para trocar`}
      disabled={busy}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tag,
        { borderColor: colors[party.color] },
        (pressed || busy) && { backgroundColor: colors.sand },
      ]}>
      <Text variant="caption" color={party.color} numberOfLines={1} style={styles.tagText}>
        {party.name}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Fatura do mês
// ---------------------------------------------------------------------------

function CardBill({ card, month, onEditCard }: { card: CreditCard; month: MonthKey; onEditCard: () => void }) {
  const overview = useCardOverview(card.id, month);
  const { owner, parties, thirdName } = useBillParties(card.owner_id);
  const [purchaseSheet, setPurchaseSheet] = useState({ open: false, key: 0 });

  return (
    <>
      {overview.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : overview.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void overview.refetch()}>
          Não deu para carregar a fatura. Confira a conexão.
        </EmptyState>
      ) : (
        <>
          <BillCard data={overview.data} parties={parties} onEditCard={onEditCard} />
          <ThirdPartyCharges data={overview.data} card={card} owner={owner} />
          <Button
            variant="secondary"
            title="Compra no cartão"
            icon={<PlusIcon size={18} color={colors.ink} />}
            onPress={() => setPurchaseSheet((s) => ({ open: true, key: s.key + 1 }))}
          />
          <BillItems data={overview.data} parties={parties} />
          <ActivePlans data={overview.data} parties={parties} />
        </>
      )}

      <PurchaseSheet
        open={purchaseSheet.open}
        card={card}
        owner={owner}
        thirdPartyName={thirdName}
        formKey={purchaseSheet.key}
        onClose={() => setPurchaseSheet((s) => ({ ...s, open: false }))}
      />
    </>
  );
}

const COLUMNS: Responsible[] = ['third_party', 'owner', 'shared'];

function BillCard({
  data,
  parties,
  onEditCard,
}: {
  data: CardOverview;
  parties: Record<Responsible, Party>;
  onEditCard: () => void;
}) {
  const cents: Record<Responsible, number> = {
    third_party: data.third_party_cents,
    owner: data.owner_cents,
    shared: data.shared_cents,
  };
  const bp: Record<Responsible, number | null> = {
    third_party: data.third_party_bp,
    owner: data.owner_bp,
    shared: data.shared_bp,
  };

  return (
    <Card style={styles.billCard}>
      <View style={styles.billHead}>
        <Text variant="label" color="inkSoft" style={styles.flex}>
          {`Fatura · ${formatMonthShort(data.bill_month)}`}
        </Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onEditCard}>
          <Text variant="caption" color="forest">
            {data.card.name}
          </Text>
        </Pressable>
      </View>
      <Money cents={data.total_cents} size="display" tone="neutral" style={styles.leftAligned} />
      <Text variant="caption" color="inkSoft">
        {`fecha ${formatDayMonth(data.closing_date)} · vence ${formatDayMonth(data.due_date)}`}
      </Text>

      {data.total_cents > 0 ? (
        <View accessibilityLabel="Divisão da fatura" style={styles.splitBar}>
          {COLUMNS.filter((r) => cents[r] > 0).map((r) => (
            <View key={r} style={{ flex: cents[r], backgroundColor: colors[parties[r].color] }} />
          ))}
        </View>
      ) : (
        <View style={styles.splitBar} />
      )}

      <View style={styles.columns}>
        {COLUMNS.map((r) => (
          <View key={r} style={styles.column}>
            <View style={styles.columnHead}>
              <Dot color={parties[r].color} />
              <Text variant="caption" color="inkSoft" numberOfLines={1} style={styles.flex}>
                {parties[r].name}
              </Text>
            </View>
            <Text variant="money" numberOfLines={1} adjustsFontSizeToFit>
              {formatBRL(cents[r])}
            </Text>
            <Text variant="caption" color="inkSoft">
              {bp[r] === null ? 'sem compras' : formatPercent(bp[r])}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Cobrança e reembolso de cada terceiro com parte nesta fatura. */
function ThirdPartyCharges({ data, card, owner }: { data: CardOverview; card: CreditCard; owner: Member }) {
  const profiles = useHouseholdProfiles();
  const pixKey = profiles.data?.find((p) => p.id === card.owner_id)?.pix_key ?? null;
  const register = useRegisterThirdPartyPayment();
  const toast = useToast();

  if (data.third_parties.length === 0) return null;

  const share = async (tp: ThirdPartyShare) => {
    const message = chargeMessage({
      name: tp.name,
      billMonth: data.bill_month,
      openCents: tp.open_cents,
      paidCents: tp.paid_cents,
      items: tp.items,
      pixKey,
    });
    try {
      await Share.share({ message });
    } catch {
      toast.show('Não foi possível abrir o compartilhamento');
    }
    if (!pixKey) toast.show(`Sem chave Pix: cadastre em Ajustar cartão (${owner.name})`);
  };

  const confirmPaid = (tp: ThirdPartyShare) =>
    Alert.alert(
      `${tp.name} pagou`,
      `Lançar ${formatBRL(tp.open_cents)} como Reembolso para ${owner.name}? Isso abate o custo desta fatura.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Lançar',
          onPress: () =>
            register.mutate(
              { cardId: card.id, billMonth: data.bill_month, thirdPartyId: tp.id },
              {
                onSuccess: () => {
                  hapticConfirm();
                  toast.show('Reembolso lançado');
                },
                onError: (error) => toast.show(cardErrorMessage(error)),
              },
            ),
        },
      ],
    );

  return (
    <>
      {data.third_parties.map((tp) => {
        const of = tp.name.toLocaleLowerCase('pt-BR') === 'mãe' ? 'da' : 'de';
        return (
          <Card key={tp.id} tone="sand" style={styles.charge}>
            {tp.open_cents > 0 ? (
              <>
                <Text>
                  {`Parte ${of} ${tp.name} em aberto: `}
                  <Text variant="money">{formatBRL(tp.open_cents)}</Text>
                </Text>
                {tp.paid_cents > 0 ? (
                  <Text variant="caption" color="inkSoft">{`Já recebido: ${formatBRL(tp.paid_cents)}`}</Text>
                ) : null}
                <View style={styles.chargeActions}>
                  <Button
                    variant="secondary"
                    size="small"
                    title={`Copiar cobrança ${of} ${tp.name}`}
                    icon={<ShareNetworkIcon size={16} color={colors.ink} />}
                    onPress={() => void share(tp)}
                  />
                  <Button
                    size="small"
                    title={`${tp.name} pagou`}
                    loading={register.isPending && register.variables?.thirdPartyId === tp.id}
                    onPress={() => confirmPaid(tp)}
                  />
                </View>
              </>
            ) : tp.open_cents === 0 ? (
              <Text color="forest">
                {`${tp.name} pagou ${formatBRL(tp.paid_cents)}${tp.last_paid_on ? ` em ${formatDateBR(tp.last_paid_on)}` : ''}. Parte quitada.`}
              </Text>
            ) : (
              <Text color="ochre">
                {`${tp.name} pagou ${formatBRL(-tp.open_cents)} a mais nesta fatura (compras trocadas de responsável depois do pagamento).`}
              </Text>
            )}
          </Card>
        );
      })}
    </>
  );
}

function BillItems({ data, parties }: { data: CardOverview; parties: Record<Responsible, Party> }) {
  const setResponsible = useSetResponsible();
  const remove = useDeletePurchase();
  const toast = useToast();

  const toggle = (item: BillItem) =>
    setResponsible.mutate(
      { purchaseId: item.purchase_id, responsible: nextResponsible(item.responsible) },
      { onError: (error) => toast.show(cardErrorMessage(error)) },
    );

  const confirmDelete = (item: BillItem) =>
    Alert.alert(
      'Excluir compra',
      item.installments > 1
        ? `Excluir "${item.label.replace(/ \d+\/\d+$/, '')}" com as ${item.installments} parcelas, de todas as faturas?`
        : `Excluir "${item.label}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () =>
            remove.mutate(item.purchase_id, {
              onSuccess: () => toast.show('Compra excluída'),
              onError: (error) => toast.show(cardErrorMessage(error)),
            }),
        },
      ],
    );

  return (
    <Section title="Na fatura">
      {data.items.length === 0 ? (
        <EmptyState>
          {`Nenhuma compra na fatura de ${monthNameLower(data.bill_month)}. Parcelas de meses anteriores aparecem aqui sozinhas.`}
        </EmptyState>
      ) : (
        <>
          <Card flush>
            {data.items.map((item, index) => (
              <Row
                key={item.installment_id}
                last={index === data.items.length - 1}
                title={item.label}
                subtitle={[item.category_name, `compra em ${formatDayMonth(item.purchase_date)}`]
                  .filter(Boolean)
                  .join(' · ')}
                onLongPress={() => confirmDelete(item)}
                accessibilityLabel={`${item.label}, segure para excluir`}
                trailing={
                  <>
                    <Money cents={item.amount_cents} tone="neutral" />
                    <ResponsibleTag
                      party={parties[item.responsible]}
                      busy={setResponsible.isPending && setResponsible.variables?.purchaseId === item.purchase_id}
                      onPress={() => toggle(item)}
                    />
                  </>
                }
              />
            ))}
          </Card>
          <Text variant="caption" color="inkSoft">
            Toque na etiqueta para trocar o responsável da compra inteira. Segure a linha para excluir.
          </Text>
        </>
      )}
    </Section>
  );
}

function ActivePlans({ data, parties }: { data: CardOverview; parties: Record<Responsible, Party> }) {
  if (data.plans.length === 0) return null;
  return (
    <Section title="Parcelamentos ativos">
      <Card flush>
        {data.plans.map((plan, index) => (
          <View key={plan.purchase_id} style={[styles.plan, index < data.plans.length - 1 && styles.divider]}>
            <View style={styles.planHead}>
              <Dot color={parties[plan.responsible].color} />
              <Text numberOfLines={1} style={styles.flex}>
                {plan.description}
              </Text>
              <Money cents={plan.installment_cents} tone="neutral" />
            </View>
            <ProgressBar
              valueBp={plan.progress_bp}
              tone="forest"
              accessibilityLabel={`${plan.paid_count} de ${plan.installments} parcelas`}
            />
            <Text variant="caption" color="inkSoft">
              {`${plan.paid_count} de ${plan.installments} pagas · termina em ${formatMonthShort(plan.last_bill_month)}`}
            </Text>
          </View>
        ))}
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Acerto do casal
// ---------------------------------------------------------------------------

const SHORT_LIST = 5;

function CoupleSettlementSection({ month }: { month: MonthKey }) {
  const settlement = useCoupleSettlement(month);
  const settle = useSettleCouple();
  const { me, partner } = useHousehold();
  const toast = useToast();
  const [expanded, setExpanded] = useState(false);

  const memberOf = (id: string | null): Member =>
    id === me.id ? me : id === partner?.id && partner ? partner : { id, name: '?', color: 'ink' };
  const monthName = monthNameLower(month);

  if (settlement.isPending) {
    return (
      <Section title="Acerto do casal">
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      </Section>
    );
  }
  if (settlement.isError) {
    return (
      <Section title="Acerto do casal">
        <EmptyState actionLabel="Tentar de novo" onAction={() => void settlement.refetch()}>
          Não deu para carregar o acerto. Confira a conexão.
        </EmptyState>
      </Section>
    );
  }

  const data = settlement.data;
  if (!data.ready) {
    return (
      <Section title="Acerto do casal">
        <EmptyState>Quando a outra pessoa entrar na casa com o código, o acerto do mês aparece aqui.</EmptyState>
      </Section>
    );
  }

  const debtor = memberOf(data.debtor_id);
  const creditor = memberOf(data.creditor_id);
  const items = expanded ? data.items : data.items.slice(0, SHORT_LIST);
  const advancedLine = data.advanced
    .map((a) => `${memberOf(a.user_id).name} adiantou ${formatBRL(a.cents)}`)
    .join(' · ');

  const confirmSettle = () =>
    Alert.alert(
      'Marcar como quitado',
      `Registrar que ${debtor.name} transferiu ${formatBRL(data.amount_cents)} para ${creditor.name} pelo acerto de ${monthName}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitado',
          onPress: () =>
            settle.mutate(month, {
              onSuccess: () => {
                hapticConfirm();
                toast.show('Acerto registrado');
              },
              onError: (error) => toast.show(cardErrorMessage(error)),
            }),
        },
      ],
    );

  return (
    <Section title="Acerto do casal">
      <Card style={styles.settleCard}>
        {data.amount_cents > 0 ? (
          <View style={styles.settleSentence}>
            <Avatar name={debtor.name} color={debtor.color} size={24} />
            <Text variant="heading" style={styles.flex}>
              {`${debtor.name} transfere ${formatBRL(data.amount_cents)} para ${creditor.name}`}
            </Text>
          </View>
        ) : (
          <Text variant="heading" color="forest">
            {data.items.length > 0 || data.transfers.length > 0
              ? `Tudo acertado em ${monthName}`
              : `Nada do Casal realizado em ${monthName} ainda`}
          </Text>
        )}
        <Text variant="caption" color="inkSoft">
          {data.transfers.length > 0 ? `${advancedLine} · Pix de acerto já feitos abatidos` : advancedLine}
        </Text>
        {data.amount_cents > 0 ? (
          <Button title="Marcar como quitado" loading={settle.isPending} onPress={confirmSettle} />
        ) : null}
      </Card>

      {data.items.length > 0 || data.transfers.length > 0 ? (
        <Card flush>
          {items.map((item, index) => {
            const payer = memberOf(item.paid_by);
            const last = index === items.length - 1 && data.transfers.length === 0;
            return (
              <Row
                key={item.id}
                last={last}
                leading={<Avatar name={payer.name} color={payer.color} />}
                title={item.description}
                subtitle={`${payer.name} pagou ${formatBRL(item.amount_cents)} · ${formatDayMonth(item.date)}`}
                trailing={<Money cents={item.advanced_cents} tone="neutral" />}
              />
            );
          })}
          {data.transfers.map((t, index) => {
            const from = memberOf(t.from_user);
            return (
              <Row
                key={t.id}
                last={index === data.transfers.length - 1}
                leading={<Avatar name={from.name} color={from.color} />}
                title={t.description}
                subtitle={`Pix de ${from.name} · ${formatDayMonth(t.date)}`}
                trailing={<Money cents={-t.amount_cents} tone="neutral" />}
              />
            );
          })}
        </Card>
      ) : null}

      {data.items.length > SHORT_LIST ? (
        <Button
          variant="text"
          title={expanded ? 'Ver menos' : `Ver todos os ${data.items.length} itens`}
          onPress={() => setExpanded((e) => !e)}
        />
      ) : null}
      {data.items.length > 0 ? (
        <Text variant="caption" color="inkSoft">
          Valor à direita: a parte do outro que quem pagou adiantou.
        </Text>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  flex: { flex: 1 },
  leftAligned: { textAlign: 'left' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  billCard: { gap: space[2] },
  billHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  splitBar: {
    flexDirection: 'row',
    height: 8,
    gap: 2,
    marginTop: space[2],
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  columns: { flexDirection: 'row', gap: space[3], marginTop: space[2] },
  column: { flex: 1, gap: space[1], minWidth: 0 },
  columnHead: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  charge: { gap: space[2] },
  chargeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  tag: {
    minHeight: 28,
    maxWidth: 88,
    paddingHorizontal: space[2],
    borderWidth: 1,
    borderRadius: radius.control,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  tagText: { fontFamily: fonts.bodyMedium },
  plan: { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] },
  planHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  settleCard: { gap: space[2] },
  settleSentence: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
