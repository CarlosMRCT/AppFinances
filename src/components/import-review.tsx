import { useState } from 'react';

import { Avatar, Button, EmptyState, Field, Money, Segmented, SelectField, Sheet, Text, useToast } from '@/components/ui';
import { billMonthFor, useCards, useEnsureThirdParty, useThirdParties } from '@/lib/card';
import { COUPLE, memberById, useHousehold, type Person } from '@/lib/household';
import type { ParseResult } from '@/lib/import/parse';
import { FLAG_LABELS, type ReviewItem } from '@/lib/import/review';
import { useImportAccountLines, useImportCardBill, type CardImportItem } from '@/lib/import/use-import';
import { PAYMENT_LABEL, useCategories, type TransactionInsert } from '@/lib/ledger';
import { addMonths, formatDayMonth, formatMonth } from '@/lib/month';
import { useAuth } from '@/providers/auth-provider';

export type ReviewState = {
  result: ParseResult;
  items: ReviewItem[];
  /** "Texto colado", "extrato.csv"… */
  sourceLabel: string;
};

const THIRD_PARTY_NEW = 'tp:new';

type WhoseOption = { value: string; label: string; person: Pick<Person, 'name' | 'tone' | 'initials'> };

function maxDate(items: ReviewItem[]): string {
  return items.reduce((max, i) => (i.date > max ? i.date : max), items[0]?.date ?? '');
}

/**
 * Pré-visualização em lista de extrato. Cada linha mostra a categoria sugerida,
 * de quem é e por que veio desmarcada (já lançado, Pix de ida e volta).
 * Tocar na linha abre a edição; o botão de baixo lança os marcados.
 */
export function ImportReview({
  review,
  onChange,
  onDone,
  onCancel,
}: {
  review: ReviewState;
  onChange: (items: ReviewItem[]) => void;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const { members } = useHousehold();
  const categories = useCategories();
  const cards = useCards();
  const thirdParties = useThirdParties();
  const ensureThirdParty = useEnsureThirdParty();
  const importAccount = useImportAccountLines();
  const importCard = useImportCardBill();
  const { toast } = useToast();
  const [editing, setEditing] = useState<ReviewItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isCard = review.result.isCard;
  const [cardId, setCardId] = useState<string>('');
  const card = cards.data?.find((c) => c.id === cardId) ?? cards.data?.[0];
  const suggestedBill = card ? billMonthFor(card.closing_day, maxDate(review.items)) : null;
  const [billMonth, setBillMonth] = useState<string>('');
  const bill = billMonth || suggestedBill || '';

  const categoryName = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? null;

  const whoseOptions: WhoseOption[] = isCard
    ? [
        {
          value: 'owner',
          label: memberById(members, card?.owner_id)?.name ?? 'Dono do cartão',
          person: memberById(members, card?.owner_id) ?? COUPLE,
        },
        { value: 'shared', label: COUPLE.name, person: COUPLE },
        ...((thirdParties.data?.length ?? 0) > 0
          ? (thirdParties.data ?? []).map((tp) => ({
              value: `tp:${tp.id}`,
              label: tp.name,
              person: { name: tp.name, tone: 'amber' as const },
            }))
          : [{ value: THIRD_PARTY_NEW, label: 'Mãe', person: { name: 'Mãe', tone: 'amber' as const } }]),
      ]
    : [
        ...members.map((m) => ({ value: m.id ?? m.slug, label: m.name, person: m })),
        { value: 'casal', label: COUPLE.name, person: COUPLE },
      ];
  const whoseOf = (value: string) => whoseOptions.find((o) => o.value === value) ?? whoseOptions[0];

  const selected = review.items.filter((i) => i.include);
  const update = (key: string, patch: Partial<ReviewItem>) =>
    onChange(review.items.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const commitAccount = async () => {
    const rows: TransactionInsert[] = selected.map((i) => {
      const shared = i.whose === 'casal';
      const owner = shared ? me : i.whose;
      return {
        kind: i.direction === 'in' ? 'income' : 'expense',
        description: i.description.trim().slice(0, 120),
        amount_cents: i.amountCents,
        date: i.date,
        competence_month: i.date.slice(0, 7),
        category_id: i.categoryId,
        payment_method: i.method,
        status: 'done',
        scope: shared ? 'shared' : 'personal',
        owner_id: owner,
        owner_share_pct: shared ? 50 : null,
        paid_by: owner,
        is_refund: i.direction === 'in' && categoryName(i.categoryId) === 'Reembolso',
        reconciled: true,
      };
    });
    const count = await importAccount.mutateAsync(rows);
    onDone(count === 1 ? '1 lançamento importado' : `${count} lançamentos importados`);
  };

  const commitCard = async () => {
    if (!card || !bill) return;
    let newThirdParty: string | null = null;
    if (selected.some((i) => i.whose === THIRD_PARTY_NEW)) newThirdParty = await ensureThirdParty.mutateAsync(null);
    const items: CardImportItem[] = selected.map((i) => {
      const tp = i.whose === THIRD_PARTY_NEW ? newThirdParty : i.whose.startsWith('tp:') ? i.whose.slice(3) : null;
      return {
        description: i.description.trim().slice(0, 110),
        amount_cents: i.amountCents,
        date: i.date,
        number: i.installment?.number ?? 1,
        installments: i.installment?.total ?? 1,
        category_id: i.categoryId,
        responsible: tp ? 'third_party' : i.whose === 'shared' ? 'shared' : 'owner',
        third_party_id: tp,
      };
    });
    const count = await importCard.mutateAsync({ cardId: card.id, billMonth: bill, items });
    const skipped = items.length - count;
    onDone(
      `${count === 1 ? '1 compra lançada' : `${count} compras lançadas`} na fatura de ${formatMonth(bill).toLowerCase()}` +
        (skipped > 0 ? `. ${skipped} já estava${skipped > 1 ? 'm' : ''} no cartão.` : ''),
    );
  };

  const commit = async () => {
    setError(null);
    try {
      if (isCard) await commitCard();
      else await commitAccount();
    } catch (e) {
      console.error(e);
      setError('Não deu para lançar. Nada foi gravado; confira a conexão e tente de novo.');
      toast('Não deu para lançar');
    }
  };

  const busy = importAccount.isPending || importCard.isPending || ensureThirdParty.isPending;
  const blockedCard = isCard && (!card || !bill);
  const ignored = review.items.length - selected.length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Text>{isCard ? 'Fatura do cartão' : 'Extrato da conta'}</Text>
          <Text variant="caption">
            {review.sourceLabel} · {review.items.length} {review.items.length === 1 ? 'linha' : 'linhas'}
            {review.result.skipped > 0 ? ` · ${review.result.skipped} não deu para ler` : ''}
          </Text>
        </div>
        <Button variant="text" onClick={onCancel}>
          Descartar
        </Button>
      </div>

      {isCard ? (
        (cards.data?.length ?? 0) === 0 ? (
          <EmptyState>
            Nenhum cartão cadastrado. Cadastre o cartão na aba Cartão e volte para importar a fatura.
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Cartão"
              value={card?.id ?? ''}
              onChange={(e) => {
                setCardId(e.target.value);
                setBillMonth('');
              }}
              options={(cards.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
            {suggestedBill ? (
              <SelectField
                label="Fatura de"
                value={bill}
                onChange={(e) => setBillMonth(e.target.value)}
                options={[-1, 0, 1].map((d) => {
                  const m = addMonths(suggestedBill, d);
                  return { value: m, label: formatMonth(m) };
                })}
              />
            ) : null}
          </div>
        )
      ) : null}

      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <ul className="divide-y divide-line">
          {review.items.map((item) => {
            const whose = whoseOf(item.whose);
            const category = categoryName(item.categoryId) ?? 'Sem categoria';
            const signed = item.direction === 'in' ? item.amountCents : -item.amountCents;
            return (
              <li key={item.key} className="flex min-h-14 items-center gap-3 px-4 py-3">
                <input
                  type="checkbox"
                  checked={item.include}
                  onChange={(e) => update(item.key, { include: e.target.checked })}
                  aria-label={`Lançar ${item.description}`}
                  className="size-5 shrink-0 accent-blue"
                />
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={item.include ? 'min-w-0 flex-1' : 'min-w-0 flex-1 opacity-60'}>
                    <span className="block truncate text-[15px] leading-6 text-ink">{item.description}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-ink-soft">
                      {whose ? <Avatar person={whose.person} size="xs" decorative /> : null}
                      <span className="truncate">
                        {formatDayMonth(item.date)} · {category}
                      </span>
                    </span>
                    {item.flag ? (
                      <span className="block text-[13px] leading-5 text-amber">{FLAG_LABELS[item.flag]}</span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <Money cents={signed} tone={signed > 0 ? 'auto' : 'neutral'} signed={signed > 0} />
                    {item.installment ? (
                      <span className="text-[13px] leading-5 text-ink-soft">
                        {item.installment.number}/{item.installment.total}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {error ? (
        <p role="alert" className="text-[14px] leading-5 text-coral">
          {error}
        </p>
      ) : null}

      <div
        className="sticky z-20 flex flex-col gap-1 bg-paper pt-2"
        style={{ bottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 8px)' }}>
        <Button block loading={busy} disabled={selected.length === 0 || blockedCard} onClick={() => void commit()}>
          {selected.length === 1 ? 'Lançar 1 item' : `Lançar ${selected.length} itens`}
        </Button>
        <Text variant="caption" className="text-center">
          Entram como realizados e conferidos com o banco
          {ignored > 0 ? ` · ${ignored} fora` : ''}
        </Text>
      </div>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} title="Revisar linha">
        {editing ? (
          <ItemEditor
            key={editing.key}
            item={editing}
            isCard={isCard}
            whoseOptions={whoseOptions}
            categories={(categories.data ?? []).filter(
              (c) => c.kind === (editing.direction === 'in' ? 'income' : 'expense'),
            )}
            onSave={(patch) => {
              update(editing.key, patch);
              setEditing(null);
            }}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

function ItemEditor({
  item,
  isCard,
  whoseOptions,
  categories,
  onSave,
}: {
  item: ReviewItem;
  isCard: boolean;
  whoseOptions: WhoseOption[];
  categories: { id: string; name: string }[];
  onSave: (patch: Partial<ReviewItem>) => void;
}) {
  const [description, setDescription] = useState(item.description);
  const [categoryId, setCategoryId] = useState(item.categoryId ?? '');
  const [whose, setWhose] = useState(item.whose);
  const [include, setInclude] = useState(item.include);
  const max = isCard ? 110 : 120;
  const invalid = description.trim().length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <Text variant="caption" className="min-w-0 break-words">
          {formatDayMonth(item.date)} · {isCard ? 'Crédito' : PAYMENT_LABEL[item.method]} · veio como “{item.original}”
        </Text>
        <Money cents={item.direction === 'in' ? item.amountCents : -item.amountCents} tone="neutral" />
      </div>
      {item.flag ? <EmptyState>{FLAG_LABELS[item.flag]}. Marque se quiser lançar mesmo assim.</EmptyState> : null}
      <Field
        label="Descrição"
        value={description}
        maxLength={max}
        onChange={(e) => setDescription(e.target.value)}
        error={invalid ? 'Escreva uma descrição.' : undefined}
      />
      <SelectField
        label="Categoria"
        placeholder="Sem categoria"
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
      />
      {item.categorySource && categoryId === (item.categoryId ?? '') ? (
        <Text variant="caption" className="-mt-3">
          {item.categorySource === 'history' ? 'Sugerida pelo que já foi lançado antes.' : 'Sugerida pela palavra-chave da categoria.'}
        </Text>
      ) : null}
      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">De quem é</span>
        <Segmented
          label="De quem é"
          value={whose}
          onChange={setWhose}
          options={whoseOptions.map((o) => ({ value: o.value, label: o.label }))}
        />
      </div>
      <label className="flex items-center gap-3 text-[15px] leading-6 text-ink">
        <input
          type="checkbox"
          className="size-5 accent-blue"
          checked={include}
          onChange={(e) => setInclude(e.target.checked)}
        />
        Lançar esta linha
      </label>
      <Button
        block
        disabled={invalid}
        onClick={() => onSave({ description: description.trim(), categoryId: categoryId || null, whose, include })}>
        Pronto
      </Button>
    </div>
  );
}
