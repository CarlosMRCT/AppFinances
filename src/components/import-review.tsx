import { useQuery } from '@tanstack/react-query';
import { CaretLeftIcon, CaretRightIcon, CheckSquareIcon, SquareIcon } from 'phosphor-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Money,
  Row,
  Section,
  Segmented,
  Text,
  useToast,
} from '@/components/ui';
import { useCards, useThirdParties, type CreditCard, type ThirdParty } from '@/hooks/use-card';
import { COUPLE, useHousehold, type Member } from '@/hooks/use-household';
import {
  fetchCategoryHistory,
  fetchExistingByDate,
  fetchExistingCardBill,
  useImportAccountLines,
  useImportCardBill,
  type CardBillImportItem,
} from '@/hooks/use-import';
import { useCategories, type Category } from '@/hooks/use-month-data';
import { hapticConfirm } from '@/lib/haptics';
import type { ParseResult } from '@/lib/import/parse';
import { buildHistoryIndex, buildReviewItems, FLAG_LABELS, type ReviewItem } from '@/lib/import/review';
import { PAYMENT_LABELS } from '@/lib/labels';
import { addMonths, formatDayMonth, formatMonth, type MonthKey } from '@/lib/month';
import { colors, space } from '@/theme';
import type { TablesInsert } from '@/types/database';

type Mode = 'account' | 'card';

/** Fatura em que cai uma compra (mesma regra de card_bill_month no banco). */
function billMonthOf(date: string, closingDay: number): MonthKey {
  const month = date.slice(0, 7);
  return Number(date.slice(8, 10)) >= closingDay ? addMonths(month, 1) : month;
}

/** Fatura sugerida: a da compra à vista mais recente (parcelas antigas têm data da compra original). */
function suggestedBillMonth(parsed: ParseResult, card: CreditCard | undefined): MonthKey | null {
  if (!card) return null;
  const purchases = parsed.lines.filter((l) => l.amountCents < 0);
  const plain = purchases.filter((l) => !l.installment);
  const dates = (plain.length > 0 ? plain : purchases).map((l) => l.date).sort();
  const latest = dates[dates.length - 1];
  return latest ? billMonthOf(latest, card.closing_day) : null;
}

type ImportReviewProps = {
  parsed: ParseResult;
  /** De onde veio: "Texto colado", nome do arquivo, "Exemplo". */
  sourceLabel: string;
  /** Exemplo: mostra o fluxo inteiro, mas não grava nada. */
  demo?: boolean;
  onCancel: () => void;
  onDone: () => void;
};

/**
 * Pré-visualização em lista de extrato. Cada linha: categoria sugerida (histórico, depois
 * palavras da categoria), de quem é (padrão: quem importou), duplicados e Pix de ida e volta
 * desmarcados. Tocar na linha ajusta; "Lançar N itens" grava tudo de uma vez.
 */
export function ImportReview({ parsed, sourceLabel, demo = false, onCancel, onDone }: ImportReviewProps) {
  const { householdId, me, partner } = useHousehold();
  const toast = useToast();
  const categories = useCategories();
  const cards = useCards();
  const thirdParties = useThirdParties();
  const importAccount = useImportAccountLines();
  const importCard = useImportCardBill();

  const [mode, setMode] = useState<Mode>(parsed.isCard ? 'card' : 'account');
  const [cardChoice, setCardChoice] = useState<string | null>(null);
  const [billChoice, setBillChoice] = useState<MonthKey | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cardList = cards.data ?? [];
  const card = cardList.find((c) => c.id === cardChoice) ?? cardList.find((c) => c.owner_id === me.id) ?? cardList[0];
  const billMonth = billChoice ?? suggestedBillMonth(parsed, card);

  const dates = parsed.lines.map((l) => l.date).sort();
  const from = dates[0];
  const to = dates[dates.length - 1];

  const history = useQuery({ queryKey: ['import', 'history'], queryFn: fetchCategoryHistory, staleTime: 60_000 });
  const existing = useQuery({
    queryKey: ['import', 'existing', mode, card?.id ?? null, billMonth, from, to],
    enabled: mode === 'account' ? !!from : !!card && !!billMonth,
    queryFn: () => (mode === 'account' ? fetchExistingByDate(from, to) : fetchExistingCardBill(card!.id, billMonth!)),
  });

  const analysisKey = `${mode}|${card?.id ?? ''}|${billMonth ?? ''}`;
  const baseItems = useMemo(() => {
    if (!history.data || !existing.data || !categories.data) return null;
    return buildReviewItems(parsed.lines, {
      isCard: mode === 'card',
      categories: categories.data,
      history: buildHistoryIndex(history.data),
      existing: existing.data,
      defaultWhose: mode === 'card' ? 'owner' : 'me',
    });
  }, [parsed.lines, mode, history.data, existing.data, categories.data]);

  // Ajustes da pessoa por linha. Trocar conta/fatura, cartão ou mês recomeça a análise.
  const [overrides, setOverrides] = useState<{ key: string; byItem: Record<string, Partial<ReviewItem>> }>({
    key: analysisKey,
    byItem: {},
  });
  const byItem = overrides.key === analysisKey ? overrides.byItem : {};
  const items = (baseItems ?? []).map((item) => ({ ...item, ...byItem[item.key] }));
  const sorted = [...items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  // Na fatura, pagamento e crédito (valor positivo) nunca viram compra.
  const included = items.filter((i) => i.include && (mode === 'account' || i.direction === 'out'));

  const update = (key: string, patch: Partial<ReviewItem>) =>
    setOverrides((current) => {
      const base = current.key === analysisKey ? current.byItem : {};
      return { key: analysisKey, byItem: { ...base, [key]: { ...base[key], ...patch } } };
    });

  const counts = {
    duplicate: items.filter((i) => i.flag === 'duplicate').length,
    pix: items.filter((i) => i.flag === 'pix_pair').length,
  };

  const whoseLabel = (whose: string): string => {
    if (mode === 'card') {
      if (whose === 'owner') return 'Dono do cartão';
      if (whose === 'shared') return COUPLE.name;
      return thirdParties.data?.find((t) => `tp:${t.id}` === whose)?.name ?? 'Mãe';
    }
    return whose === 'partner' ? (partner?.name ?? 'Parceiro') : whose === 'couple' ? COUPLE.name : me.name;
  };

  const memberOf = (whose: string): Member | null => {
    if (mode === 'card') {
      if (whose === 'shared') return COUPLE;
      if (whose === 'owner') return card?.owner_id === partner?.id && partner ? partner : me;
      return null;
    }
    return whose === 'partner' && partner ? partner : whose === 'couple' ? COUPLE : me;
  };

  const commit = async () => {
    if (!householdId || !me.id) return;
    setError(null);
    const bad = included.find((i) => i.description.trim() === '');
    if (bad) {
      setError('Tem item sem descrição. Toque nele para ajustar.');
      return;
    }
    if (demo) {
      toast.show(`Exemplo: ${included.length} ${included.length === 1 ? 'item seria lançado' : 'itens seriam lançados'}. Nada foi gravado.`);
      onDone();
      return;
    }

    try {
      let count: number;
      if (mode === 'account') {
        const rows: TablesInsert<'transactions'>[] = included.map((i) => {
          const kind = i.direction === 'in' ? 'income' : 'expense';
          const ownerId = i.whose === 'partner' && partner?.id ? partner.id : me.id!;
          const category = categories.data?.find((c) => c.id === i.categoryId);
          return {
            household_id: householdId,
            owner_id: ownerId,
            paid_by: ownerId,
            kind,
            description: i.description.trim().slice(0, 200),
            amount_cents: i.amountCents,
            date: i.date,
            competence_month: i.date.slice(0, 7),
            category_id: category && category.kind === kind ? category.id : null,
            payment_method: i.method,
            status: 'done',
            scope: i.whose === 'couple' ? 'shared' : 'personal',
            owner_share_pct: i.whose === 'couple' ? 50 : null,
            reconciled: true,
          };
        });
        count = await importAccount.mutateAsync(rows);
      } else {
        if (!card || !billMonth) return;
        const cardItems: CardBillImportItem[] = included.map((i) => ({
            description: i.description.trim().slice(0, 110),
            amount_cents: i.amountCents,
            date: i.date,
            number: i.installment?.number ?? 1,
            installments: i.installment?.total ?? 1,
            category_id: i.categoryId,
            responsible: i.whose === 'shared' ? 'shared' : i.whose.startsWith('tp:') ? 'third_party' : 'owner',
            // tp: sem id = terceiro padrão da casa (o banco cria "Mãe" se não houver).
            third_party_id: i.whose.startsWith('tp:') ? i.whose.slice(3) || null : null,
          }));
        count = await importCard.mutateAsync({ cardId: card.id, billMonth, items: cardItems });
      }
      hapticConfirm();
      toast.show(count === 1 ? '1 item lançado' : `${count} itens lançados`);
      onDone();
    } catch {
      setError('Não foi possível lançar. Nada foi gravado. Confira a conexão e tente de novo.');
    }
  };

  const loading = history.isPending || categories.isPending || (existing.isPending && existing.fetchStatus !== 'idle');
  const editingItem = items.find((i) => i.key === editing) ?? null;
  const busy = importAccount.isPending || importCard.isPending;

  return (
    <>
      <Section title="Conferir antes de lançar" right={<Button variant="text" title="Cancelar" onPress={onCancel} />}>
        <Text color="inkSoft">
          {[
            sourceLabel,
            `${parsed.lines.length} ${parsed.lines.length === 1 ? 'linha lida' : 'linhas lidas'}`,
            parsed.skipped > 0 ? `${parsed.skipped} sem data ou valor` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        <Segmented<Mode>
          accessibilityLabel="Extrato da conta ou fatura do cartão"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'account', label: 'Extrato da conta' },
            { value: 'card', label: 'Fatura do cartão' },
          ]}
        />

        {mode === 'card' ? (
          <CardPicker
            cards={cardList}
            loading={cards.isPending}
            card={card}
            billMonth={billMonth}
            onCard={(id) => {
              setCardChoice(id);
              setBillChoice(null);
            }}
            onBill={setBillChoice}
          />
        ) : null}
      </Section>

      {mode === 'card' && !card && !cards.isPending ? null : loading ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : history.isError || existing.isError || categories.isError ? (
        <EmptyState
          actionLabel="Tentar de novo"
          onAction={() => {
            void history.refetch();
            void existing.refetch();
            void categories.refetch();
          }}>
          Não deu para conferir com o que já foi lançado. Confira a conexão.
        </EmptyState>
      ) : (
        <>
          {counts.duplicate > 0 || counts.pix > 0 ? (
            <Text variant="caption" color="ochre">
              {[
                counts.duplicate > 0
                  ? `${counts.duplicate} já ${counts.duplicate === 1 ? 'lançado' : 'lançados'}`
                  : null,
                counts.pix > 0 ? `${counts.pix} Pix de ida e volta` : null,
              ]
                .filter(Boolean)
                .join(' · ') + '. Vieram desmarcados; toque para incluir.'}
            </Text>
          ) : null}

          <Card flush>
            {sorted.map((item, index) => {
              const member = memberOf(item.whose);
              const category = categories.data?.find((c) => c.id === item.categoryId);
              const subtitle = [
                formatDayMonth(item.date),
                item.installment ? `${item.installment.number}/${item.installment.total}` : null,
                category?.name ?? 'sem categoria',
                mode === 'account' ? PAYMENT_LABELS[item.method] : null,
                member ? null : whoseLabel(item.whose),
                item.flag ? FLAG_LABELS[item.flag] : null,
              ]
                .filter(Boolean)
                .join(' · ');
              const signed = item.direction === 'in' ? item.amountCents : -item.amountCents;
              return (
                <Row
                  key={item.key}
                  last={index === sorted.length - 1}
                  title={item.description || '(sem descrição)'}
                  subtitle={subtitle}
                  onPress={() => setEditing(item.key)}
                  accessibilityLabel={`${item.description}, ${item.include ? 'vai ser lançado' : 'fora'}. Ajustar`}
                  leading={
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: item.include }}
                      accessibilityLabel={item.include ? 'Tirar da importação' : 'Incluir na importação'}
                      hitSlop={10}
                      onPress={() => update(item.key, { include: !item.include })}>
                      {item.include ? (
                        <CheckSquareIcon size={24} color={colors.forest} />
                      ) : (
                        <SquareIcon size={24} color={colors.inkSoft} />
                      )}
                    </Pressable>
                  }
                  trailing={
                    <View style={styles.trailing}>
                      <Money cents={signed} tone={item.include ? 'auto' : 'neutral'} showPlus={signed > 0} />
                      {member ? <Avatar name={member.name} color={member.color} size={20} /> : null}
                    </View>
                  }
                />
              );
            })}
          </Card>

          {demo ? (
            <Text variant="caption" color="ochre">
              Dados fictícios. No exemplo, nada é gravado.
            </Text>
          ) : null}
          <Text variant="caption" color="inkSoft">
            {mode === 'card'
              ? 'Cada linha vira compra no cartão, já conferida. Compra parcelada entra com as parcelas que faltam.'
              : 'Entram como realizados e já conferidos com o banco.'}
          </Text>

          {error ? <Text color="terracotta">{error}</Text> : null}
          <Button
            title={included.length === 1 ? 'Lançar 1 item' : `Lançar ${included.length} itens`}
            disabled={included.length === 0 || (mode === 'card' && (!card || !billMonth))}
            loading={busy}
            onPress={() => void commit()}
          />
        </>
      )}

      <ItemSheet
        item={editingItem}
        mode={mode}
        categories={categories.data ?? []}
        me={me}
        partner={partner}
        card={card}
        thirdParties={thirdParties.data ?? []}
        onChange={(patch) => editingItem && update(editingItem.key, patch)}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function CardPicker({
  cards,
  loading,
  card,
  billMonth,
  onCard,
  onBill,
}: {
  cards: CreditCard[];
  loading: boolean;
  card: CreditCard | undefined;
  billMonth: MonthKey | null;
  onCard: (id: string) => void;
  onBill: (month: MonthKey) => void;
}) {
  if (loading) return <ActivityIndicator color={colors.forest} />;
  if (!card) {
    return <EmptyState>Nenhum cartão cadastrado. Cadastre na aba Cartão para importar a fatura.</EmptyState>;
  }
  return (
    <View style={styles.group}>
      {cards.length > 1 ? (
        <View style={styles.chips}>
          {cards.map((c) => (
            <Chip key={c.id} label={c.name} selected={c.id === card.id} onPress={() => onCard(c.id)} />
          ))}
        </View>
      ) : null}
      {billMonth ? (
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fatura anterior"
            hitSlop={12}
            onPress={() => onBill(addMonths(billMonth, -1))}>
            <CaretLeftIcon size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.monthLabel}>{`Fatura de ${formatMonth(billMonth).toLocaleLowerCase('pt-BR')}`}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próxima fatura"
            hitSlop={12}
            onPress={() => onBill(addMonths(billMonth, 1))}>
            <CaretRightIcon size={20} color={colors.ink} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function ItemSheet({
  item,
  mode,
  categories,
  me,
  partner,
  card,
  thirdParties,
  onChange,
  onClose,
}: {
  item: ReviewItem | null;
  mode: Mode;
  categories: Category[];
  me: Member;
  partner: Member | null;
  card: CreditCard | undefined;
  thirdParties: ThirdParty[];
  onChange: (patch: Partial<ReviewItem>) => void;
  onClose: () => void;
}) {
  const kind = item?.direction === 'in' ? 'income' : 'expense';
  const options = categories.filter((c) => c.kind === kind);
  const cardOwner = card && partner && card.owner_id === partner.id ? partner : me;

  return (
    <BottomSheet open={!!item} onClose={onClose} title="Ajustar item" scrollable>
      {item ? (
        <View style={styles.sheet}>
          <Text color="inkSoft">{item.original}</Text>
          {item.flag ? (
            <Text variant="caption" color="ochre">
              {FLAG_LABELS[item.flag]}
            </Text>
          ) : null}

          <View style={styles.chips}>
            <Chip
              label={item.include ? 'Vai ser lançado' : 'Fora da importação'}
              selected={item.include}
              onPress={() => onChange({ include: !item.include })}
            />
          </View>

          <Field
            inSheet
            label="Descrição"
            value={item.description}
            maxLength={mode === 'card' ? 110 : 200}
            onChangeText={(description) => onChange({ description })}
          />

          {mode === 'account' ? (
            <Segmented<'out' | 'in'>
              accessibilityLabel="Saída ou entrada"
              value={item.direction}
              onChange={(direction) => {
                const current = categories.find((c) => c.id === item.categoryId);
                const nextKind = direction === 'in' ? 'income' : 'expense';
                onChange({ direction, categoryId: current && current.kind !== nextKind ? null : item.categoryId });
              }}
              options={[
                { value: 'out', label: 'Saída' },
                { value: 'in', label: 'Entrada' },
              ]}
            />
          ) : null}

          <View style={styles.group}>
            <Text variant="label" color="inkSoft">
              De quem é
            </Text>
            {mode === 'account' ? (
              <Segmented<string>
                accessibilityLabel="De quem é"
                value={item.whose}
                onChange={(whose) => onChange({ whose })}
                options={[
                  { value: 'me', label: me.name, leading: <Avatar name={me.name} color={me.color} size={20} /> },
                  ...(partner
                    ? [
                        {
                          value: 'partner',
                          label: partner.name,
                          leading: <Avatar name={partner.name} color={partner.color} size={20} />,
                        },
                      ]
                    : []),
                  {
                    value: 'couple',
                    label: COUPLE.name,
                    leading: <Avatar name={COUPLE.name} color={COUPLE.color} size={20} />,
                  },
                ]}
              />
            ) : (
              <View style={styles.chips}>
                <Chip label={cardOwner.name} selected={item.whose === 'owner'} onPress={() => onChange({ whose: 'owner' })} />
                <Chip label={COUPLE.name} selected={item.whose === 'shared'} onPress={() => onChange({ whose: 'shared' })} />
                {(thirdParties.length > 0 ? thirdParties : [{ id: '', name: 'Mãe' }]).map((t) => (
                  <Chip
                    key={t.id || 'default'}
                    label={t.name}
                    selected={item.whose === `tp:${t.id}`}
                    onPress={() => onChange({ whose: `tp:${t.id}` })}
                  />
                ))}
              </View>
            )}
          </View>

          <View style={styles.group}>
            <Text variant="label" color="inkSoft">
              Categoria
            </Text>
            <View style={styles.chips}>
              {options.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={item.categoryId === c.id}
                  onPress={() =>
                    onChange({ categoryId: item.categoryId === c.id ? null : c.id, categorySource: null })
                  }
                />
              ))}
            </View>
            {item.categorySource ? (
              <Text variant="caption" color="inkSoft">
                {item.categorySource === 'history' ? 'Sugerida pelo que vocês já lançaram.' : 'Sugerida pelas palavras da categoria.'}
              </Text>
            ) : null}
          </View>

          <Button title="Pronto" onPress={onClose} />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  group: { gap: space[2] },
  sheet: { gap: space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  monthLabel: { flex: 1, textAlign: 'center' },
});
