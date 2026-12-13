import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from '@phosphor-icons/react';
import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Money,
  MoneyField,
  ProgressBar,
  Row,
  RowList,
  Screen,
  Section,
  Segmented,
  SelectField,
  Sheet,
  Text,
  buttonClasses,
  useToast,
} from '@/components/ui';
import {
  NEXT_RESPONSIBLE,
  billMonthFor,
  useActiveInstallments,
  useAddCardPurchase,
  useCardBill,
  useCardBillItems,
  useCards,
  useCreateCard,
  useEnsureThirdParty,
  useRegisterThirdPartyPayment,
  useSavePixKey,
  useSetResponsible,
  useThirdParties,
  type CardBill,
  type CardBillItem,
  type CardResponsible,
} from '@/lib/card';
import { cn } from '@/lib/cn';
import { COUPLE, memberById, useHousehold, type Person } from '@/lib/household';
import { useCategories } from '@/lib/ledger';
import { formatBRL } from '@/lib/money';
import {
  formatDayMonth,
  formatMonth,
  formatMonthShort,
  monthName,
  monthNameFrom,
  todaySaoPaulo,
  type MonthKey,
} from '@/lib/month';
import { useCoupleSettlement, useCoupleSettlementItems, useSettleCouple } from '@/lib/settlement';
import { usePeriod } from '@/lib/use-period';
import { useAuth } from '@/providers/auth-provider';

type CreditCard = NonNullable<ReturnType<typeof useCards>['data']>[number];

/** Quem aparece em cada coluna da fatura. */
type BillPeople = Record<CardResponsible, Pick<Person, 'name' | 'tone' | 'initials'>>;

/** "da Mãe", "de Vera". */
function ofName(name: string): string {
  return name.trim().toLowerCase() === 'mãe' ? `da ${name}` : `de ${name}`;
}

export function CardScreen() {
  const { month, ready: periodReady } = usePeriod();
  const { householdId, ready } = useHousehold();
  const cards = useCards();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newCardOpen, setNewCardOpen] = useState(false);

  const card = cards.data?.find((c) => c.id === selectedId) ?? cards.data?.[0];

  return (
    <Screen title="Cartão & Acerto">
      {!ready || !periodReady || (householdId && cards.isPending) ? (
        <Text tone="soft">Carregando…</Text>
      ) : !householdId ? (
        <EmptyState>Sua conta ainda não está ligada a uma casa.</EmptyState>
      ) : cards.isError ? (
        <EmptyState>Não deu para carregar os cartões. Confira a conexão.</EmptyState>
      ) : !card ? (
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={() => setNewCardOpen(true)}>
              Cadastrar cartão
            </Button>
          }>
          Nenhum cartão cadastrado. Cadastre o cartão com o dia de fechamento para as compras caírem na fatura certa.
        </EmptyState>
      ) : (
        <>
          {cards.data && cards.data.length > 1 ? (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Cartão">
              {cards.data.map((c) => (
                <Chip key={c.id} selected={c.id === card.id} onClick={() => setSelectedId(c.id)}>
                  {c.name}
                </Chip>
              ))}
            </div>
          ) : null}
          <CardSections key={card.id} card={card} month={month} onNewCard={() => setNewCardOpen(true)} />
        </>
      )}

      {householdId ? <SettlementSection month={month} /> : null}

      <Sheet open={newCardOpen} onOpenChange={setNewCardOpen} title="Novo cartão">
        {newCardOpen ? (
          <NewCardForm
            onDone={(id) => {
              setSelectedId(id);
              setNewCardOpen(false);
            }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

// -----------------------------------------------------------------------------
// Fatura, lista e parcelamentos de um cartão
// -----------------------------------------------------------------------------

function CardSections({ card, month, onNewCard }: { card: CreditCard; month: MonthKey; onNewCard: () => void }) {
  const { members } = useHousehold();
  const bill = useCardBill(card.id, month);
  const items = useCardBillItems(card.id, month);
  const installments = useActiveInstallments(card.id, month);
  const thirdParties = useThirdParties();
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseKey, setPurchaseKey] = useState(0);
  const [chargeOpen, setChargeOpen] = useState(false);
  const { toast } = useToast();

  const owner = memberById(members, card.owner_id) ?? { name: 'Dono', tone: 'ink' as const };
  const thirdPartyName = bill.data?.third_party_name ?? thirdParties.data?.[0]?.name ?? 'Mãe';
  const thirdPartyId = bill.data?.third_party_id ?? thirdParties.data?.[0]?.id ?? null;
  const people: BillPeople = {
    third_party: { name: thirdPartyName, tone: 'ochre' },
    owner,
    shared: COUPLE,
  };

  const openPurchase = () => {
    setPurchaseKey((k) => k + 1);
    setPurchaseOpen(true);
  };

  return (
    <>
      <Section
        label={`Fatura de ${monthName(month)}`}
        aside={
          <button type="button" onClick={onNewCard} className="text-[14px] leading-5 text-forest hover:underline">
            Novo cartão
          </button>
        }>
        {bill.isPending ? (
          <Text tone="soft">Carregando…</Text>
        ) : bill.isError ? (
          <EmptyState>Não deu para carregar a fatura. Confira a conexão.</EmptyState>
        ) : (
          <BillCard bill={bill.data} month={month} people={people} onCharge={() => setChargeOpen(true)} />
        )}
        <Button variant="secondary" icon={<PlusIcon size={18} aria-hidden />} onClick={openPurchase} block>
          Compra no cartão
        </Button>
      </Section>

      <Section label="Na fatura">
        {items.isPending ? (
          <Text tone="soft">Carregando…</Text>
        ) : items.isError ? (
          <EmptyState>Não deu para carregar as compras. Confira a conexão.</EmptyState>
        ) : items.data.length === 0 ? (
          <EmptyState>
            Nenhuma compra na fatura de {monthName(month)}. Lance em “Compra no cartão” e as parcelas caem nas faturas
            certas.
          </EmptyState>
        ) : (
          <>
            <RowList>
              {items.data.map((item) => (
                <BillItemRow key={item.installment_id} item={item} people={people} thirdPartyId={thirdPartyId} />
              ))}
            </RowList>
            <Text variant="caption">
              Toque na etiqueta para trocar de quem é a compra. Vale para todas as parcelas dela.
            </Text>
          </>
        )}
      </Section>

      {installments.data && installments.data.length > 0 ? (
        <Section label="Parcelamentos">
          <RowList>
            {installments.data.map((p) => (
              <div key={p.purchase_id} className="px-4 py-3">
                <ProgressBar
                  label={p.description}
                  detail={
                    <>
                      {p.paid_count} de {p.installments} · {formatBRL(p.installment_cents)}
                    </>
                  }
                  spentPct={p.paid_pct}
                  tone="forest"
                  ariaLabel={`Parcelas de ${p.description}`}
                  footer={`termina em ${monthNameFrom(p.last_bill_month, month)}`}
                />
              </div>
            ))}
          </RowList>
        </Section>
      ) : null}

      <Sheet open={purchaseOpen} onOpenChange={setPurchaseOpen} title="Compra no cartão" description={card.name}>
        {purchaseOpen ? (
          <PurchaseForm
            key={purchaseKey}
            card={card}
            people={people}
            thirdPartyId={thirdPartyId}
            onDone={(message) => {
              setPurchaseOpen(false);
              toast(message);
            }}
          />
        ) : null}
      </Sheet>

      {bill.data && items.data ? (
        <Sheet
          open={chargeOpen}
          onOpenChange={setChargeOpen}
          title={`Cobrança ${ofName(thirdPartyName)}`}
          description={`Fatura de ${monthName(month)}`}>
          <ChargeSheet
            bill={bill.data}
            items={items.data}
            month={month}
            onPaid={(message) => {
              setChargeOpen(false);
              toast(message);
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
}

function BillCard({
  bill,
  month,
  people,
  onCharge,
}: {
  bill: CardBill;
  month: MonthKey;
  people: BillPeople;
  onCharge: () => void;
}) {
  const payment = useRegisterThirdPartyPayment();
  const { toast } = useToast();
  const third = people.third_party.name;

  const columns: { key: CardResponsible; cents: number; pct: number | null; fill: string }[] = [
    { key: 'third_party', cents: bill.third_party_cents, pct: bill.third_party_pct, fill: 'bg-ochre' },
    {
      key: 'owner',
      cents: bill.owner_cents,
      pct: bill.owner_pct,
      fill: people.owner.tone === 'terracotta' ? 'bg-terracotta' : people.owner.tone === 'forest' ? 'bg-forest' : 'bg-ink-soft',
    },
    { key: 'shared', cents: bill.shared_cents, pct: bill.shared_pct, fill: 'bg-ink' },
  ];

  const registerPayment = async () => {
    try {
      const cents = await payment.mutateAsync({ cardId: bill.card_id, month });
      toast(`Reembolso de ${formatBRL(cents)} lançado`);
    } catch (error) {
      console.error(error);
      toast('Não deu para registrar. Tente de novo.');
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <Text variant="caption">Fatura · {formatMonthShort(month)}</Text>
          <Text variant="caption" className="tabular">
            fecha {formatDayMonth(bill.closing_date)}
          </Text>
        </div>
        <div className="mt-1">
          <Money cents={bill.total_cents} size="display" tone="neutral" />
        </div>
        <Text variant="caption" className="tabular">
          {bill.card_name} · vence {formatDayMonth(bill.due_date)}
        </Text>
      </div>

      {bill.total_cents > 0 ? (
        <div
          role="img"
          aria-label={columns
            .map((c) => `${people[c.key].name} ${c.pct ?? 0}%`)
            .join(', ')}
          className="flex h-2 gap-px overflow-hidden bg-sand">
          {columns
            .filter((c) => c.cents > 0)
            .map((c) => (
              // Largura proporcional ao valor de cada um: sem arredondamento de %.
              <div
                key={c.key}
                className={cn('h-full basis-0 transition-[flex-grow] duration-200 ease-out', c.fill)}
                style={{ flexGrow: c.cents }}
              />
            ))}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        {columns.map((c) => (
          <div key={c.key} className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5 text-[13px] leading-5 text-ink-soft">
              <Avatar person={people[c.key]} size="xs" decorative />
              <span className="truncate">{people[c.key].name}</span>
            </span>
            <Money cents={c.cents} tone="neutral" className="self-start" />
            <span className="tabular text-[13px] leading-5 text-ink-soft">
              {c.pct === null ? 'sem compras' : `${c.pct}%`}
            </span>
          </div>
        ))}
      </div>

      {bill.third_party_cents > 0 ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          {bill.third_party_paid_cents > 0 ? (
            <Text variant="caption">
              {third} já pagou {formatBRL(bill.third_party_paid_cents)}
              {bill.third_party_due_cents > 0 ? `. Falta ${formatBRL(bill.third_party_due_cents)}.` : '. Tudo certo.'}
            </Text>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onCharge}>
              Copiar cobrança {ofName(third)}
            </Button>
            {bill.third_party_due_cents > 0 ? (
              <Button size="sm" loading={payment.isPending} onClick={() => void registerPayment()}>
                {third} pagou
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function BillItemRow({
  item,
  people,
  thirdPartyId,
}: {
  item: CardBillItem;
  people: BillPeople;
  thirdPartyId: string | null;
}) {
  const setResponsible = useSetResponsible();
  const ensureThirdParty = useEnsureThirdParty();
  const { toast } = useToast();

  // Enquanto salva, a etiqueta já mostra o próximo responsável.
  const pending = setResponsible.isPending || ensureThirdParty.isPending;
  const shown: CardResponsible = setResponsible.isPending
    ? setResponsible.variables.responsible
    : item.responsible;
  const person = people[shown];

  const cycle = async () => {
    const next = NEXT_RESPONSIBLE[item.responsible];
    try {
      const third = next === 'third_party' ? await ensureThirdParty.mutateAsync(thirdPartyId) : null;
      await setResponsible.mutateAsync({ purchaseId: item.purchase_id, responsible: next, thirdPartyId: third });
    } catch (error) {
      console.error(error);
      toast('Não deu para trocar. Tente de novo.');
    }
  };

  return (
    <Row
      title={item.label}
      subtitle={[item.category_name, `compra em ${formatDayMonth(item.purchase_date)}`].filter(Boolean).join(' · ')}
      trailing={<Money cents={item.amount_cents} tone="neutral" />}
      trailingCaption={
        <button
          type="button"
          disabled={pending}
          onClick={() => void cycle()}
          aria-label={`De quem é: ${person.name}. Tocar para trocar.`}
          className="mt-1 inline-flex h-7 items-center gap-1.5 rounded-field border border-line bg-surface px-2 text-[13px] text-ink hover:bg-sand disabled:opacity-60">
          <Avatar person={person} size="xs" decorative />
          {person.name}
        </button>
      }
    />
  );
}

// -----------------------------------------------------------------------------
// Cobrança da Mãe
// -----------------------------------------------------------------------------

function chargeText(bill: CardBill, items: CardBillItem[], month: MonthKey): string {
  const name = bill.third_party_name ?? 'Mãe';
  const greeting = name.trim().toLowerCase() === 'mãe' ? 'mãe' : name;
  const lines = [
    `Oi, ${greeting}! Sua parte na fatura de ${monthName(month)}: ${formatBRL(bill.third_party_cents)}`,
    ...items
      .filter((i) => i.responsible === 'third_party')
      .map((i) => `- ${i.label}: ${formatBRL(i.amount_cents)}`),
  ];
  if (bill.owner_pix_key) lines.push(`Pix: ${bill.owner_pix_key}`);
  return lines.join('\n');
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Navegadores sem a API (ou sem permissão): seleção num textarea temporário.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

function ChargeSheet({
  bill,
  items,
  month,
  onPaid,
}: {
  bill: CardBill;
  items: CardBillItem[];
  month: MonthKey;
  onPaid: (message: string) => void;
}) {
  const { session } = useAuth();
  const { members } = useHousehold();
  const savePix = useSavePixKey();
  const payment = useRegisterThirdPartyPayment();
  const { toast } = useToast();
  const [pixDraft, setPixDraft] = useState('');

  const text = chargeText(bill, items, month);
  const third = bill.third_party_name ?? 'Mãe';
  const owner = memberById(members, bill.owner_id);
  const isOwner = session?.user.id === bill.owner_id;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ text });
    } catch (error) {
      // Fechar a janela de compartilhar não é erro.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error(error);
      toast('Não deu para compartilhar. Use Copiar.');
    }
  };

  const copy = async () => {
    toast((await copyToClipboard(text)) ? 'Cobrança copiada' : 'Não deu para copiar.');
  };

  const savePixKey = async () => {
    if (!session) return;
    try {
      await savePix.mutateAsync({ userId: session.user.id, pixKey: pixDraft });
      toast('Chave Pix salva');
    } catch (error) {
      console.error(error);
      toast('Não deu para salvar a chave. Tente de novo.');
    }
  };

  const registerPayment = async () => {
    try {
      const cents = await payment.mutateAsync({ cardId: bill.card_id, month });
      onPaid(`Reembolso de ${formatBRL(cents)} lançado`);
    } catch (error) {
      console.error(error);
      toast('Não deu para registrar. Tente de novo.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <pre className="rounded-card bg-sand p-4 font-sans text-[15px] leading-6 whitespace-pre-wrap text-ink">{text}</pre>

      {!bill.owner_pix_key ? (
        isOwner ? (
          <div className="flex items-end gap-2">
            <Field
              label="Sua chave Pix"
              hint="Vai no fim da mensagem. Fica salva para as próximas."
              value={pixDraft}
              onChange={(e) => setPixDraft(e.target.value)}
              autoComplete="off"
              className="flex-1"
            />
            <Button
              variant="secondary"
              loading={savePix.isPending}
              disabled={pixDraft.trim() === ''}
              onClick={() => void savePixKey()}
              className="mb-6">
              Salvar
            </Button>
          </div>
        ) : (
          <Text variant="caption">
            {owner?.name ?? 'O dono do cartão'} ainda não salvou a chave Pix. A mensagem vai sem ela.
          </Text>
        )
      ) : null}

      {canShare ? (
        <Button block onClick={() => void share()}>
          Enviar
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => void copy()}>
            Copiar
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses({ variant: 'primary' })}>
            Abrir no WhatsApp
          </a>
        </div>
      )}

      {bill.third_party_due_cents > 0 ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <Text variant="caption">
            Quando o Pix chegar, registre aqui: entra como Reembolso e abate o custo do cartão.
          </Text>
          <Button variant="secondary" block loading={payment.isPending} onClick={() => void registerPayment()}>
            {third} pagou {formatBRL(bill.third_party_due_cents)}
          </Button>
        </div>
      ) : (
        <Text variant="caption">
          {third} já pagou a parte desta fatura.
        </Text>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Formulários
// -----------------------------------------------------------------------------

const RESPONSIBLES = ['third_party', 'owner', 'shared'] as const;

const purchaseSchema = z.object({
  description: z.string().trim().min(1, 'Escreva onde foi a compra.').max(100, 'Até 100 caracteres.'),
  installmentCents: z.number().int().positive('Informe o valor da parcela.'),
  installments: z
    .number('Informe o número de parcelas.')
    .int('Use um número inteiro.')
    .min(1, 'De 1 a 72.')
    .max(72, 'De 1 a 72.'),
  responsible: z.enum(RESPONSIBLES),
  categoryId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
});

type PurchaseValues = z.infer<typeof purchaseSchema>;

function PurchaseForm({
  card,
  people,
  thirdPartyId,
  onDone,
}: {
  card: CreditCard;
  people: BillPeople;
  thirdPartyId: string | null;
  onDone: (message: string) => void;
}) {
  const categories = useCategories();
  const add = useAddCardPurchase();
  const ensureThirdParty = useEnsureThirdParty();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseValues>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      description: '',
      installmentCents: 0,
      installments: 1,
      responsible: 'owner',
      categoryId: '',
      date: todaySaoPaulo(),
    },
  });

  const [date, installments] = useWatch({ control, name: ['date', 'installments'] });
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const firstBill = validDate ? billMonthFor(card.closing_day, date) : null;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const third =
        values.responsible === 'third_party' ? await ensureThirdParty.mutateAsync(thirdPartyId) : null;
      await add.mutateAsync({
        cardId: card.id,
        description: values.description.trim(),
        installmentCents: values.installmentCents,
        installments: values.installments,
        responsible: values.responsible,
        thirdPartyId: third,
        categoryId: values.categoryId || null,
        purchaseDate: values.date,
      });
      onDone('Compra lançada');
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
    }
  });

  const categoryOptions = (categories.data ?? [])
    .filter((c) => c.kind === 'expense')
    .map((c) => ({ value: c.id, label: c.name }));

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Field
        label="Estabelecimento"
        placeholder="Ex.: Shein, Pisos do Bosque"
        autoComplete="off"
        maxLength={100}
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="grid grid-cols-[1fr_112px] gap-3">
        <Controller
          control={control}
          name="installmentCents"
          render={({ field, fieldState }) => (
            <MoneyField
              label="Valor da parcela"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <Field
          label="Parcelas"
          type="number"
          inputMode="numeric"
          min={1}
          max={72}
          step={1}
          error={errors.installments?.message}
          {...register('installments', { valueAsNumber: true })}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">De quem é</span>
        <Controller
          control={control}
          name="responsible"
          render={({ field }) => (
            <Segmented
              label="De quem é"
              value={field.value}
              onChange={field.onChange}
              options={RESPONSIBLES.map((r) => ({
                value: r,
                label: people[r].name,
                leading: <Avatar person={people[r]} size="xs" decorative />,
              }))}
            />
          )}
        />
      </div>

      <SelectField label="Categoria" placeholder="Sem categoria" options={categoryOptions} {...register('categoryId')} />

      <Field
        label="Data da compra"
        type="date"
        error={errors.date?.message}
        hint={
          firstBill
            ? Number.isInteger(installments) && installments > 1
              ? `1ª parcela na fatura de ${formatMonth(firstBill).toLowerCase().replace(' ', ' de ')}`
              : `Cai na fatura de ${formatMonth(firstBill).toLowerCase().replace(' ', ' de ')}`
            : undefined
        }
        {...register('date')}
      />

      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting}>
        Salvar
      </Button>
    </form>
  );
}

const cardSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome ao cartão.').max(40, 'Até 40 caracteres.'),
  closingDay: z.number('Informe o dia.').int('Use um número inteiro.').min(1, 'De 1 a 31.').max(31, 'De 1 a 31.'),
  dueDay: z.number('Informe o dia.').int('Use um número inteiro.').min(1, 'De 1 a 31.').max(31, 'De 1 a 31.'),
});

type CardValues = z.infer<typeof cardSchema>;

function NewCardForm({ onDone }: { onDone: (id: string) => void }) {
  const create = useCreateCard();
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CardValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: { name: '', closingDay: 3, dueDay: 10 },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const id = await create.mutateAsync({
        name: values.name.trim(),
        closing_day: values.closingDay,
        due_day: values.dueDay,
      });
      toast('Cartão cadastrado');
      onDone(id);
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
    }
  });

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Field label="Nome" placeholder="Ex.: Nubank" autoComplete="off" error={errors.name?.message} {...register('name')} />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Fecha no dia"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          error={errors.closingDay?.message}
          {...register('closingDay', { valueAsNumber: true })}
        />
        <Field
          label="Vence no dia"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          error={errors.dueDay?.message}
          {...register('dueDay', { valueAsNumber: true })}
        />
      </div>
      <Text variant="caption">Compra no dia do fechamento ou depois cai na fatura do mês seguinte. O cartão fica no seu nome.</Text>
      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" block loading={isSubmitting}>
        Salvar
      </Button>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Acerto do casal
// -----------------------------------------------------------------------------

const SHORT_LIST = 5;

function SettlementSection({ month }: { month: MonthKey }) {
  const { members } = useHousehold();
  const result = useCoupleSettlement(month);
  const items = useCoupleSettlementItems(month);
  const settle = useSettleCouple();
  const { toast } = useToast();
  const [showAll, setShowAll] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const name = (id: string | null | undefined) => memberById(members, id)?.name ?? 'Alguém';
  const mes = monthName(month);

  const markSettled = async () => {
    try {
      const cents = await settle.mutateAsync(month);
      setConfirming(false);
      toast(`Acerto de ${formatBRL(cents)} registrado`);
    } catch (error) {
      console.error(error);
      toast('Não deu para registrar o acerto. Tente de novo.');
    }
  };

  const list = items.data ?? [];
  const visible = showAll ? list : list.slice(0, SHORT_LIST);

  // Vindo do bloco "Acerto do casal" do Início: rola até aqui quando a tela inteira
  // terminar de carregar (antes disso a fatura ainda empurraria a seção para baixo).
  const { hash } = useLocation();
  const settled = useIsFetching() === 0 && result.isSuccess;
  const scrolled = useRef(false);
  useEffect(() => {
    if (hash !== '#acerto' || !settled || scrolled.current) return;
    // Uma consulta pode começar logo depois de outra terminar: espera a tela parar de mudar.
    const timer = window.setTimeout(() => {
      scrolled.current = true;
      document.getElementById('acerto')?.scrollIntoView();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [hash, settled]);

  return (
    <Section id="acerto" label={`Acerto de ${mes}`}>
      {result.isPending ? (
        <Text tone="soft">Carregando…</Text>
      ) : result.isError ? (
        <EmptyState>Não deu para carregar o acerto. Confira a conexão.</EmptyState>
      ) : result.data.net_cents > 0 && result.data.debtor && result.data.creditor ? (
        <Card className="flex flex-col gap-3">
          <p className="text-[17px] leading-6 font-medium text-ink">
            {name(result.data.debtor)} transfere{' '}
            <span className="tabular whitespace-nowrap">{formatBRL(result.data.net_cents)}</span> para{' '}
            {name(result.data.creditor)}
          </p>
          <Text variant="caption">
            O que cada um adiantou nos gastos da casa em {mes}, menos os Pix de acerto já feitos.
          </Text>
          {confirming ? (
            <div className="flex flex-col gap-2 rounded-card bg-sand p-3">
              <Text>Marcar como quitado cria o lançamento do Pix de acerto de {mes}.</Text>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                  Cancelar
                </Button>
                <Button size="sm" loading={settle.isPending} onClick={() => void markSettled()}>
                  Confirmar
                </Button>
              </div>
            </div>
          ) : (
            <Button className="self-start" onClick={() => setConfirming(true)}>
              Marcar como quitado
            </Button>
          )}
        </Card>
      ) : result.data.item_count > 0 ? (
        <EmptyState>Tudo certo entre vocês em {mes}.</EmptyState>
      ) : (
        <EmptyState>
          Nada para acertar em {mes}. Quando um pagar um gasto da casa, a parte do outro aparece aqui.
        </EmptyState>
      )}

      {list.length > 0 ? (
        <>
          <RowList>
            {visible.map((i) => {
              const payer = memberById(members, i.creditor);
              return (
                <Row
                  key={`${i.id}-${i.debtor}`}
                  leading={payer ? <Avatar person={payer} /> : null}
                  title={i.description}
                  subtitle={
                    i.kind === 'settlement'
                      ? `${formatDayMonth(i.date)} · Pix de ${name(i.creditor)} para ${name(i.debtor)}`
                      : `${formatDayMonth(i.date)} · ${name(i.creditor)} pagou ${formatBRL(i.amount_cents)}`
                  }
                  trailing={<Money cents={i.advanced_cents} tone="neutral" />}
                  trailingCaption={i.kind === 'settlement' ? 'acerto' : `parte de ${name(i.debtor)}`}
                />
              );
            })}
          </RowList>
          {list.length > SHORT_LIST ? (
            <Button variant="text" className="self-start" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Mostrar menos' : `Ver todos (${list.length})`}
            </Button>
          ) : null}
        </>
      ) : null}
    </Section>
  );
}
