import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import {
  Avatar,
  Button,
  EmptyState,
  Field,
  Money,
  MoneyField,
  Row,
  RowList,
  Section,
  Segmented,
  SelectField,
  Sheet,
  Text,
  useToast,
} from '@/components/ui';
import { COUPLE, memberById, useHousehold } from '@/lib/household';
import {
  PAYMENT_LABEL,
  useCategories,
  useDeleteRecurring,
  useRecurringItems,
  useSaveRecurring,
  type RecurringItem,
} from '@/lib/ledger';
import { useAuth } from '@/providers/auth-provider';

/** Ajustes > Fixos: o que se repete todo mês. Cada fixo vira previsto quando o mês abre. */
export function FixedSettingsScreen() {
  const { members, householdId, ready } = useHousehold();
  const items = useRecurringItems();
  const [editing, setEditing] = useState<RecurringItem | 'new' | null>(null);
  // Cada abertura monta um formulário novo, com os valores daquela abertura.
  const [formKey, setFormKey] = useState(0);
  const { toast } = useToast();

  const open = (item: RecurringItem | 'new') => {
    setEditing(item);
    setFormKey((k) => k + 1);
  };

  const active = items.data?.filter((i) => i.is_active) ?? [];
  const paused = items.data?.filter((i) => !i.is_active) ?? [];

  const renderRow = (item: RecurringItem) => {
    const owner = item.scope === 'shared' ? COUPLE : (memberById(members, item.owner_id) ?? COUPLE);
    return (
      <Row
        key={item.id}
        onClick={() => open(item)}
        leading={<Avatar person={owner} />}
        title={item.description}
        subtitle={[`dia ${item.day_of_month}`, item.categories?.name, PAYMENT_LABEL[item.payment_method]]
          .filter(Boolean)
          .join(' · ')}
        trailing={<Money cents={item.amount_cents} tone="neutral" className={item.is_active ? undefined : 'opacity-60'} />}
      />
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Text variant="title">Fixos</Text>
          <Text variant="caption">
            O que se repete todo mês. Quando um mês abre pela primeira vez, cada fixo ativo entra como previsto.
          </Text>
        </div>
        {householdId ? (
          <Button size="sm" icon={<PlusIcon size={18} aria-hidden />} onClick={() => open('new')} className="shrink-0">
            Novo fixo
          </Button>
        ) : null}
      </div>

      {!ready || items.isPending ? (
        <Text tone="soft">Carregando…</Text>
      ) : !householdId ? (
        <EmptyState>Sua conta ainda não está ligada a uma casa.</EmptyState>
      ) : items.isError ? (
        <EmptyState>Não deu para carregar os fixos. Confira a conexão.</EmptyState>
      ) : items.data.length === 0 ? (
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={() => open('new')}>
              Cadastrar fixo
            </Button>
          }>
          Nenhum fixo cadastrado. Coloque o que se repete todo mês, como aluguel, internet e academia.
        </EmptyState>
      ) : (
        <>
          {active.length > 0 ? <RowList>{active.map(renderRow)}</RowList> : null}
          {paused.length > 0 ? (
            <Section label="Pausados">
              <RowList>{paused.map(renderRow)}</RowList>
            </Section>
          ) : null}
        </>
      )}

      <Sheet
        open={editing !== null}
        onOpenChange={(next) => {
          if (!next) setEditing(null);
        }}
        title={editing === 'new' ? 'Novo fixo' : 'Editar fixo'}>
        {editing !== null ? (
          <RecurringForm
            key={formKey}
            item={editing === 'new' ? null : editing}
            onDone={(message) => {
              setEditing(null);
              toast(message);
            }}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

const PAYMENTS = ['debit', 'pix', 'credit', 'cash'] as const;

const schema = z.object({
  description: z.string().trim().min(1, 'Escreva uma descrição.').max(120, 'Até 120 caracteres.'),
  amountCents: z.number().int().positive('Informe um valor maior que zero.'),
  dayOfMonth: z.number('Informe o dia.').int('Use um número inteiro.').min(1, 'De 1 a 31.').max(31, 'De 1 a 31.'),
  /** user_id do membro ou "casal". */
  whose: z.string().min(1),
  payment: z.enum(PAYMENTS),
  categoryId: z.string(),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function RecurringForm({ item, onDone }: { item: RecurringItem | null; onDone: (message: string) => void }) {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const { members } = useHousehold();
  const categories = useCategories();
  const save = useSaveRecurring();
  const remove = useDeleteRecurring();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          description: item.description,
          amountCents: item.amount_cents,
          dayOfMonth: item.day_of_month,
          whose: item.scope === 'shared' ? 'casal' : item.owner_id,
          payment: (PAYMENTS as readonly string[]).includes(item.payment_method)
            ? (item.payment_method as FormValues['payment'])
            : 'pix',
          categoryId: item.category_id ?? '',
          isActive: item.is_active,
        }
      : {
          description: '',
          amountCents: 0,
          dayOfMonth: 10,
          whose: 'casal',
          payment: 'pix',
          categoryId: '',
          isActive: true,
        },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const shared = values.whose === 'casal';
    // No da casa, o dono é quem cadastrou (ou quem já era, na edição).
    const ownerId = shared ? (item?.owner_id ?? me) : values.whose;
    try {
      await save.mutateAsync({
        id: item?.id,
        values: {
          description: values.description.trim(),
          amount_cents: values.amountCents,
          day_of_month: values.dayOfMonth,
          scope: shared ? 'shared' : 'personal',
          owner_id: ownerId,
          payment_method: values.payment,
          category_id: values.categoryId || null,
          is_active: values.isActive,
        },
      });
      onDone(item ? 'Fixo alterado' : 'Fixo cadastrado');
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
    }
  });

  const onDelete = async () => {
    if (!item) return;
    try {
      await remove.mutateAsync(item.id);
      onDone('Fixo excluído');
    } catch (error) {
      console.error(error);
      setServerError('Não deu para excluir. Tente de novo.');
    }
  };

  const categoryOptions = (categories.data ?? [])
    .filter((c) => c.kind === 'expense')
    .map((c) => ({ value: c.id, label: c.name }));

  // O select nativo só mostra a categoria salva se as opções já existirem ao montar.
  if (categories.isPending) return <Text tone="soft">Carregando…</Text>;

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Field
        label="Descrição"
        placeholder="Ex.: aluguel, internet"
        autoComplete="off"
        maxLength={120}
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="grid grid-cols-[1fr_96px] gap-3">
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
        <Field
          label="Dia"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          step={1}
          error={errors.dayOfMonth?.message}
          {...register('dayOfMonth', { valueAsNumber: true })}
        />
      </div>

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
        <Text variant="caption">Os da casa entram meio a meio no acerto.</Text>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">Pagamento</span>
        <Controller
          control={control}
          name="payment"
          render={({ field }) => (
            <Segmented
              label="Pagamento"
              value={field.value}
              onChange={field.onChange}
              options={PAYMENTS.map((p) => ({ value: p, label: PAYMENT_LABEL[p] }))}
            />
          )}
        />
      </div>

      <SelectField label="Categoria" placeholder="Sem categoria" options={categoryOptions} {...register('categoryId')} />

      {item ? (
        <label className="flex items-start gap-3 text-[15px] leading-6 text-ink">
          <input type="checkbox" className="mt-1 size-4 accent-forest" {...register('isActive')} />
          <span>
            Ativo
            <span className="block text-[13px] leading-5 text-ink-soft">
              Pausado, deixa de entrar nos próximos meses. Os previstos ainda em aberto deste mês em diante saem.
            </span>
          </span>
        </label>
      ) : null}

      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting}>
        {item ? 'Salvar alterações' : 'Salvar'}
      </Button>

      {item ? (
        confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-card bg-sand p-4">
            <Text>
              Excluir “{item.description}”? Os previstos ainda em aberto deste mês em diante saem; o que já foi pago
              fica.
            </Text>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                loading={remove.isPending}
                onClick={() => void onDelete()}
                className="bg-terracotta hover:bg-terracotta/90 active:bg-terracotta/80">
                Excluir
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="text" onClick={() => setConfirmDelete(true)} className="self-center text-terracotta">
            Excluir fixo
          </Button>
        )
      ) : null}
    </form>
  );
}
