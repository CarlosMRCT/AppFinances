import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { AttachmentIcon, StagedAttachments, TransactionAttachments } from '@/components/attachments';
import { Button, EmptyState, Field, MoneyField, Row, RowList, Segmented, SelectField, Text } from '@/components/ui';
import {
  attachmentTitle,
  useUpdateAttachment,
  useUploadAttachment,
  type Attachment,
  type PreparedFile,
} from '@/lib/attachments';
import { COUPLE, memberById, useHousehold } from '@/lib/household';
import {
  PAYMENT_LABEL,
  useCategories,
  useDescriptionSuggestions,
  useSavingsBoxes,
  useSaveTransaction,
  type MonthEntry,
  type Suggestion,
  type TransactionInsert,
} from '@/lib/ledger';
import { addMonths, formatMonth, todaySaoPaulo } from '@/lib/month';
import { useAuth } from '@/providers/auth-provider';

export type LaunchRequest =
  | {
      mode: 'new';
      /** Visão aberta no header: vira o "de quem" padrão. */
      personId: string | null;
      /** Documento de "A classificar" que vira este lançamento. */
      attachment?: Attachment;
    }
  | { mode: 'edit' | 'duplicate'; entry: MonthEntry };

const PAYMENTS = ['debit', 'pix', 'credit', 'savings'] as const;
type Payment = (typeof PAYMENTS)[number];

const schema = z.object({
  direction: z.enum(['expense', 'income']),
  /** user_id do membro ou "casal". */
  whose: z.string().min(1),
  /** Dono do lançamento da casa (a quem se refere o %). */
  shareOwnerId: z.string(),
  ownerSharePct: z.number().int('Use um número inteiro.').min(0, 'De 0 a 100.').max(100, 'De 0 a 100.'),
  description: z.string().trim().min(1, 'Escreva uma descrição.').max(120, 'Até 120 caracteres.'),
  amountCents: z.number().int().positive('Informe um valor maior que zero.'),
  payment: z.enum(PAYMENTS),
  status: z.enum(['done', 'planned']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
  /** Mês em que o lançamento conta (YYYY-MM). Vazio = mês da data. */
  competence: z.string(),
  categoryId: z.string(),
  savingsBoxId: z.string(),
  isRefund: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function paymentFromEntry(entry: MonthEntry): Payment {
  if (entry.kind === 'savings_in' || entry.kind === 'savings_out') return 'savings';
  return entry.payment_method === 'cash' ? 'debit' : entry.payment_method;
}

function defaultsFor(request: LaunchRequest, me: string): FormValues {
  if (request.mode === 'new') {
    return {
      direction: 'expense',
      whose: request.personId ?? 'casal',
      shareOwnerId: me,
      ownerSharePct: 50,
      description: '',
      amountCents: 0,
      payment: 'pix',
      status: 'done',
      date: todaySaoPaulo(),
      competence: '',
      categoryId: '',
      savingsBoxId: '',
      isRefund: false,
    };
  }
  const { entry } = request;
  const shared = entry.scope === 'shared';
  return {
    direction: entry.kind === 'income' || entry.kind === 'savings_out' ? 'income' : 'expense',
    whose: shared ? 'casal' : entry.owner_id,
    shareOwnerId: shared ? entry.owner_id : me,
    ownerSharePct: entry.owner_share_pct ?? 50,
    description: entry.description,
    amountCents: entry.amount_cents,
    payment: paymentFromEntry(entry),
    status: entry.status,
    date: request.mode === 'duplicate' ? todaySaoPaulo() : entry.date,
    // Na edição, mantém a competência de quem tem data em outro mês (ex.: recebido em
    // novembro que é de dezembro). Duplicar começa de novo no mês da data.
    competence:
      request.mode === 'edit' && entry.competence_month !== entry.date.slice(0, 7) ? entry.competence_month : '',
    categoryId: entry.category_id ?? '',
    savingsBoxId: entry.savings_box_id ?? '',
    isRefund: entry.is_refund,
  };
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

/**
 * Opções de competência: o mês da data (valor vazio), o anterior e o seguinte.
 * Ex.: salário de dezembro que caiu em 28 de novembro conta em dezembro.
 */
function competenceOptions(dateMonth: string, current: string): { value: string; label: string }[] {
  const options = [
    { value: '', label: `${formatMonth(dateMonth)} (mês da data)` },
    { value: addMonths(dateMonth, -1), label: formatMonth(addMonths(dateMonth, -1)) },
    { value: addMonths(dateMonth, 1), label: formatMonth(addMonths(dateMonth, 1)) },
  ];
  if (current && current !== dateMonth && !options.some((o) => o.value === current)) {
    options.push({ value: current, label: formatMonth(current) });
  }
  return options;
}

type LaunchFormProps = {
  request: LaunchRequest;
  onDone: (message: string) => void;
};

/** Formulário do Lançar: novo, editar ou duplicar. */
export function LaunchForm({ request, onDone }: LaunchFormProps) {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const { members, householdId, ready } = useHousehold();
  const categories = useCategories();
  const boxes = useSavingsBoxes();
  const save = useSaveTransaction();
  const upload = useUploadAttachment();
  const updateAttachment = useUpdateAttachment();
  const [staged, setStaged] = useState<PreparedFile[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [descriptionFocused, setDescriptionFocused] = useState(false);

  const editing = request.mode === 'edit' ? request.entry : null;
  const fromDocument = request.mode === 'new' ? (request.attachment ?? null) : null;

  const {
    control,
    register,
    handleSubmit,
    setValue,
    getFieldState,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(request, me),
  });

  const [direction, whose, payment, description, shareOwnerId, ownerSharePct, date, competence] = useWatch({
    control,
    name: ['direction', 'whose', 'payment', 'description', 'shareOwnerId', 'ownerSharePct', 'date', 'competence'],
  });

  const debouncedDescription = useDebounced(description, 200);
  const suggestions = useDescriptionSuggestions(debouncedDescription);

  const applySuggestion = (s: Suggestion) => {
    const nextDirection = s.kind === 'income' || s.kind === 'savings_out' ? 'income' : 'expense';
    setValue('direction', nextDirection);
    setValue('description', s.description, { shouldValidate: getFieldState('description').invalid });
    if (s.kind === 'savings_in' || s.kind === 'savings_out') {
      setValue('payment', 'savings', { shouldDirty: true });
      setValue('categoryId', '');
    } else {
      setValue('payment', s.payment_method === 'cash' ? 'debit' : s.payment_method, { shouldDirty: true });
      setValue('categoryId', s.category_id ?? '', { shouldDirty: true });
    }
  };

  // Ao digitar exatamente uma descrição já usada ("Uber"), preenche categoria e
  // pagamento do último uso, se a pessoa ainda não escolheu esses campos.
  const exactMatch = suggestions.data?.find(
    (s) => s.description.trim().toLowerCase() === debouncedDescription.trim().toLowerCase(),
  );
  useEffect(() => {
    if (!exactMatch || editing) return;
    if (getFieldState('categoryId').isDirty || getFieldState('payment').isDirty) return;
    applySuggestion(exactMatch);
    // applySuggestion só usa setValue/getFieldState, estáveis no react-hook-form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exactMatch, editing]);

  if (!ready) return <Text tone="soft">Carregando…</Text>;
  if (!householdId) {
    return (
      <EmptyState>
        Sua conta ainda não está ligada a uma casa. Crie a casa ou entre com o código de convite para começar a lançar.
      </EmptyState>
    );
  }

  const categoryOptions = (categories.data ?? [])
    .filter((c) => c.kind === direction)
    .map((c) => ({ value: c.id, label: c.name }));

  const paymentOptions = (direction === 'expense' ? PAYMENTS : (['debit', 'pix', 'savings'] as const)).map((p) => ({
    value: p,
    label: p === 'savings' && direction === 'income' ? 'Resgate' : PAYMENT_LABEL[p],
  }));

  const shareOwner = memberById(members, shareOwnerId);
  const shareOther = members.find((m) => m.id !== shareOwnerId);
  const showSuggestions =
    descriptionFocused &&
    debouncedDescription.trim().length >= 2 &&
    (suggestions.data?.length ?? 0) > 0 &&
    !exactMatch;
  const isCredit = payment === 'credit';

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const shared = values.whose === 'casal';
    const ownerId = shared ? values.shareOwnerId : values.whose;
    const savings = values.payment === 'savings';
    const kind: TransactionInsert['kind'] = savings
      ? values.direction === 'expense'
        ? 'savings_in'
        : 'savings_out'
      : values.direction;
    // Quem pagou: no da casa, quem lançou; no pessoal, o dono. Na edição, mantém
    // o que estava se o dono não mudou.
    const keepPayer = editing && editing.scope === (shared ? 'shared' : 'personal') && editing.owner_id === ownerId;
    const paidBy = keepPayer ? editing.paid_by : shared ? me : ownerId;

    const row: TransactionInsert = {
      kind,
      description: values.description.trim(),
      amount_cents: values.amountCents,
      date: values.date,
      competence_month: values.competence || values.date.slice(0, 7),
      category_id: savings ? null : values.categoryId || null,
      payment_method: values.payment,
      status: values.status,
      scope: shared ? 'shared' : 'personal',
      owner_id: ownerId,
      owner_share_pct: shared ? values.ownerSharePct : null,
      paid_by: paidBy,
      is_refund: values.direction === 'income' && !savings && values.isRefund,
      savings_box_id: savings ? values.savingsBoxId || null : null,
    };

    let transactionId: string;
    try {
      transactionId = await save.mutateAsync({ id: editing?.id, values: row });
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
      return;
    }

    // O lançamento já está salvo: falha no anexo não desfaz o lançamento.
    let attachmentFailed = false;
    try {
      if (fromDocument) {
        await updateAttachment.mutateAsync({ id: fromDocument.id, values: { transaction_id: transactionId } });
      }
      for (const file of staged) {
        await upload.mutateAsync({ file, month: values.date.slice(0, 7), transactionId, kind: 'receipt' });
      }
    } catch (error) {
      console.error(error);
      attachmentFailed = true;
    }
    if (attachmentFailed) onDone('Lançado, mas o anexo não foi. Abra o lançamento e anexe de novo.');
    else onDone(editing ? 'Alterado' : 'Lançado');
  });

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Controller
        control={control}
        name="direction"
        render={({ field }) => (
          <Segmented
            label="Tipo"
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              setValue('categoryId', '');
              if (value === 'income' && payment === 'credit') setValue('payment', 'pix');
            }}
            options={[
              { value: 'expense', label: 'Saída' },
              { value: 'income', label: 'Entrada' },
            ]}
          />
        )}
      />

      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">De quem é</span>
        <Controller
          control={control}
          name="whose"
          render={({ field }) => (
            <Segmented
              label="De quem é"
              value={field.value}
              onChange={field.onChange}
              options={[
                ...members.map((m) => ({ value: m.id ?? m.slug, label: m.name })),
                { value: 'casal', label: COUPLE.name },
              ]}
            />
          )}
        />
      </div>

      {whose === 'casal' ? (
        <Controller
          control={control}
          name="ownerSharePct"
          render={({ field, fieldState }) => (
            <Field
              label={`Parte de ${shareOwner?.name ?? 'quem lançou'} (%)`}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={Number.isNaN(field.value) ? '' : field.value}
              onChange={(e) => field.onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
              onBlur={field.onBlur}
              error={fieldState.error ? (fieldState.error.message ?? 'De 0 a 100.') : undefined}
              hint={
                Number.isInteger(ownerSharePct) && ownerSharePct >= 0 && ownerSharePct <= 100
                  ? `${shareOther?.name ?? 'A outra pessoa'}: ${100 - ownerSharePct}%`
                  : undefined
              }
            />
          )}
        />
      ) : null}

      <div className="flex flex-col gap-2">
        <Field
          label="Descrição"
          placeholder={direction === 'expense' ? 'Ex.: Uber, mercado' : 'Ex.: salário'}
          autoComplete="off"
          maxLength={120}
          error={errors.description?.message}
          {...register('description', {
            onBlur: () => window.setTimeout(() => setDescriptionFocused(false), 150),
          })}
          onFocus={() => setDescriptionFocused(true)}
        />
        {showSuggestions ? (
          <ul aria-label="Usados antes" className="overflow-hidden rounded-field border border-line">
            {suggestions.data?.map((s) => (
              <li key={s.description} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applySuggestion(s);
                    setDescriptionFocused(false);
                  }}
                  className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left hover:bg-sand">
                  <span className="truncate text-[15px] leading-6 text-ink">{s.description}</span>
                  <span className="shrink-0 text-[13px] leading-5 text-ink-soft">
                    {[s.category_name, PAYMENT_LABEL[s.payment_method]].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <Controller
        control={control}
        name="amountCents"
        render={({ field, fieldState }) => (
          <MoneyField
            label="Valor"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />

      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">Pagamento</span>
        <Controller
          control={control}
          name="payment"
          render={({ field }) => (
            <Segmented label="Pagamento" value={field.value} onChange={field.onChange} options={paymentOptions} />
          )}
        />
      </div>

      {isCredit ? (
        <EmptyState>
          Compra no crédito entra pela fatura do cartão, com as parcelas: use “Compra no cartão”, na aba Cartão.
        </EmptyState>
      ) : null}

      {payment === 'savings' ? (
        (boxes.data?.length ?? 0) > 0 ? (
          <SelectField
            label="Caixinha"
            placeholder="Sem caixinha definida"
            options={(boxes.data ?? []).map((b) => ({
              value: b.id,
              label: b.institution ? `${b.name} · ${b.institution}` : b.name,
            }))}
            {...register('savingsBoxId')}
          />
        ) : (
          <Text variant="caption">
            {direction === 'expense'
              ? 'Vai para a caixinha. Nenhuma caixinha cadastrada ainda: o valor entra no saldo mesmo assim.'
              : 'Sai da caixinha e volta para a conta.'}
          </Text>
        )
      ) : null}

      {!isCredit ? (
        <>
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Segmented
                label="Situação"
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: 'done', label: 'Realizado' },
                  { value: 'planned', label: 'Previsto' },
                ]}
              />
            )}
          />

          <Field label="Data" type="date" error={errors.date?.message} {...register('date')} />

          {/^\d{4}-\d{2}/.test(date) ? (
            <SelectField
              label="Conta no mês"
              options={competenceOptions(date.slice(0, 7), competence)}
              {...register('competence')}
            />
          ) : null}

          {payment !== 'savings' ? (
            <SelectField
              label="Categoria"
              placeholder="Sem categoria"
              options={categoryOptions}
              {...register('categoryId', {
                onChange: (e: { target: { value: string } }) => {
                  const name = categories.data?.find((c) => c.id === e.target.value)?.name;
                  if (direction === 'income' && name === 'Reembolso') setValue('isRefund', true);
                },
              })}
            />
          ) : null}

          {direction === 'income' && payment !== 'savings' ? (
            <label className="flex items-start gap-3 text-[15px] leading-6 text-ink">
              <input type="checkbox" className="mt-1 size-4 accent-forest" {...register('isRefund')} />
              <span>
                Reembolso de alguém
                <span className="block text-[13px] leading-5 text-ink-soft">
                  Não conta como dinheiro do mês (ex.: a parte da mãe na fatura).
                </span>
              </span>
            </label>
          ) : null}

          {editing ? (
            <TransactionAttachments transactionId={editing.id} date={editing.date} />
          ) : (
            <>
              {fromDocument ? (
                <div className="flex flex-col gap-2">
                  <span className="text-[14px] leading-5 font-medium text-ink">Documento</span>
                  <RowList>
                    <Row
                      leading={<AttachmentIcon attachment={fromDocument} />}
                      title={attachmentTitle(fromDocument)}
                      subtitle="Fica anexado a este lançamento"
                    />
                  </RowList>
                </div>
              ) : null}
              <StagedAttachments files={staged} onChange={setStaged} />
            </>
          )}
        </>
      ) : null}

      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting} disabled={isCredit}>
        {editing ? 'Salvar alterações' : 'Salvar'}
      </Button>
    </form>
  );
}
