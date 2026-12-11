import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Field,
  Money,
  MoneyField,
  ProgressBar,
  RowList,
  Section,
  Segmented,
  Sheet,
  Text,
  useToast,
} from '@/components/ui';
import { memberById, useHousehold } from '@/lib/household';
import { formatBRL } from '@/lib/money';
import { formatDayLong, monthName, todaySaoPaulo } from '@/lib/month';
import { formatPct } from '@/lib/semaphore';
import {
  savingsErrorMessage,
  useDeleteSavingsBox,
  useSaveSavingsBox,
  useSavingsHistory,
  useSavingsMove,
  useSavingsOverview,
  type SavingsBoxLine,
} from '@/lib/savings';
import { useAuth } from '@/providers/auth-provider';

type Mode = 'detail' | 'in' | 'out' | 'edit';
type Open = { box: SavingsBoxLine | 'new'; mode: Mode } | null;

const TITLES: Record<Mode, string> = {
  detail: 'Caixinha',
  in: 'Guardar',
  out: 'Resgatar',
  edit: 'Editar caixinha',
};

/** Ajustes > Caixinha: caixinhas, saldo, meta, guardar, resgatar e histórico. */
export function SavingsSettingsScreen() {
  const { householdId, ready } = useHousehold();
  const overview = useSavingsOverview(Boolean(householdId));
  const [open, setOpen] = useState<Open>(null);
  // Cada abertura monta um formulário novo, com os valores daquela abertura.
  const [formKey, setFormKey] = useState(0);
  const { toast } = useToast();

  const show = (next: Open) => {
    setOpen(next);
    setFormKey((k) => k + 1);
  };

  // A caixinha aberta é relida da lista, para o saldo mudar logo depois de guardar.
  const openBox =
    open && open.box !== 'new' ? (overview.data?.find((b) => b.id === (open.box as SavingsBoxLine).id) ?? open.box) : null;

  const done = (message: string, back: boolean) => {
    toast(message);
    if (back && openBox) show({ box: openBox, mode: 'detail' });
    else setOpen(null);
  };

  const total = overview.data?.[0]?.total_cents ?? 0;

  let content: ReactNode;
  if (!ready || (householdId && overview.isPending)) {
    content = <Text tone="soft">Carregando…</Text>;
  } else if (!householdId) {
    content = <EmptyState>Sua conta ainda não está ligada a uma casa.</EmptyState>;
  } else if (overview.isError) {
    content = (
      <EmptyState
        action={
          <Button variant="secondary" size="sm" onClick={() => void overview.refetch()}>
            Tentar de novo
          </Button>
        }>
        Não deu para carregar a caixinha. Confira a conexão.
      </EmptyState>
    );
  } else if (!overview.data || overview.data.length === 0) {
    content = (
      <EmptyState
        action={
          <Button variant="secondary" size="sm" onClick={() => show({ box: 'new', mode: 'edit' })}>
            Criar caixinha
          </Button>
        }>
        A caixinha está vazia. Crie uma para cada lugar onde o dinheiro fica guardado, como a reserva no Nubank.
      </EmptyState>
    );
  } else {
    content = (
      <>
        <Card>
          <p className="text-[15px] leading-6 text-ink-soft">Total guardado</p>
          <Money cents={total} size="display" tone="neutral" />
        </Card>
        <RowList>
          {overview.data.map((box) => (
            <BoxRow key={box.id ?? 'sem-caixinha'} box={box} onSelect={() => show({ box, mode: 'detail' })} />
          ))}
        </RowList>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Text variant="title">Caixinha</Text>
          <Text variant="caption">
            Guardar conta como saída do mês, como na planilha. Resgatar volta como entrada.
          </Text>
        </div>
        {householdId ? (
          <Button
            size="sm"
            icon={<PlusIcon size={18} aria-hidden />}
            onClick={() => show({ box: 'new', mode: 'edit' })}
            className="shrink-0">
            Nova caixinha
          </Button>
        ) : null}
      </div>

      {content}

      <Sheet
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpen(null);
        }}
        title={open?.box === 'new' ? 'Nova caixinha' : openBox && open?.mode === 'detail' ? openBox.name : TITLES[open?.mode ?? 'detail']}>
        {open?.box === 'new' ? (
          <BoxForm key={formKey} box={null} onDone={(m) => done(m, false)} />
        ) : openBox && open ? (
          open.mode === 'detail' ? (
            <BoxDetail key={formKey} box={openBox} onMode={(mode) => show({ box: openBox, mode })} />
          ) : open.mode === 'edit' ? (
            <BoxForm key={formKey} box={openBox} onDone={(m, deleted) => done(m, !deleted)} />
          ) : (
            <MoveForm key={formKey} box={openBox} direction={open.mode} onDone={(m) => done(m, true)} />
          )
        ) : null}
      </Sheet>
    </div>
  );
}

function BoxRow({ box, onSelect }: { box: SavingsBoxLine; onSelect: () => void }) {
  const { members } = useHousehold();
  const owner = memberById(members, box.owner_id);
  const subtitle = box.id === null ? 'Lançados sem escolher a caixinha' : (box.institution ?? 'Sem instituição');
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors duration-150 hover:bg-sand active:bg-sand">
      <span className="flex w-full items-center gap-3">
        {owner ? <Avatar person={owner} /> : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-6 text-ink">{box.name}</span>
          <span className="block truncate text-[13px] leading-5 text-ink-soft">{subtitle}</span>
        </span>
        <Money cents={box.balance_cents} tone="neutral" />
      </span>
      {box.goal_cents !== null ? <GoalBar box={box} /> : null}
    </button>
  );
}

function GoalBar({ box }: { box: SavingsBoxLine }) {
  if (box.goal_cents === null) return null;
  const reached = box.goal_remaining_cents === 0;
  return (
    <ProgressBar
      className="w-full"
      ariaLabel={`Meta da caixinha ${box.name}`}
      detail={`${formatBRL(box.balance_cents)} de ${formatBRL(box.goal_cents)}`}
      label={<span className="text-[13px] leading-5 text-ink-soft">Meta</span>}
      spentPct={box.goal_pct}
      tone="forest"
      footer={
        <span className="tabular">
          {box.goal_pct !== null ? `${formatPct(box.goal_pct)} da meta` : ''}
          {reached ? ' · meta alcançada' : ` · faltam ${formatBRL(box.goal_remaining_cents ?? 0)}`}
        </span>
      }
    />
  );
}

// -----------------------------------------------------------------------------
// Detalhe: saldo, meta, ações e histórico
// -----------------------------------------------------------------------------

function BoxDetail({ box, onMode }: { box: SavingsBoxLine; onMode: (mode: Mode) => void }) {
  const history = useSavingsHistory(box.id);
  const unassigned = box.id === null;

  let list: ReactNode;
  if (history.isPending) list = <Text tone="soft">Carregando…</Text>;
  else if (history.isError) list = <Text tone="terracotta">Não deu para carregar o histórico.</Text>;
  else if (history.data.length === 0) list = <EmptyState>Nada guardado nem resgatado ainda.</EmptyState>;
  else {
    list = (
      <RowList>
        {history.data.map((move) => {
          const planned = move.status === 'planned';
          const otherMonth = move.competence_month !== move.date.slice(0, 7);
          return (
            <div key={move.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-6 text-ink">{move.description}</span>
                <span className="block truncate text-[13px] leading-5 text-ink-soft first-letter:uppercase">
                  {formatDayLong(move.date)}
                  {otherMonth ? ` · conta em ${monthName(move.competence_month)}` : ''}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <Money cents={move.signed_cents} tone={planned ? 'planned' : 'auto'} signed />
                <span className="tabular text-[13px] leading-5 text-ink-soft">
                  {planned || move.balance_after_cents === null
                    ? 'previsto'
                    : `saldo ${formatBRL(move.balance_after_cents)}`}
                </span>
              </span>
            </div>
          );
        })}
      </RowList>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Text variant="caption">{unassigned ? 'Sem caixinha' : (box.institution ?? 'Sem instituição')}</Text>
        <Money cents={box.balance_cents} size="display" tone="neutral" />
      </div>

      {box.goal_cents !== null ? <GoalBar box={box} /> : null}

      {unassigned ? (
        <Text variant="caption">
          Guardados e resgates lançados sem escolher a caixinha. Para mover para uma caixinha, edite o lançamento no
          Início.
        </Text>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => onMode('in')}>
              Guardar
            </Button>
            <Button variant="secondary" className="flex-1" disabled={box.balance_cents <= 0} onClick={() => onMode('out')}>
              Resgatar
            </Button>
          </div>
          <Button variant="text" className="self-center" onClick={() => onMode('edit')}>
            Editar caixinha
          </Button>
        </div>
      )}

      <Section label="Histórico">{list}</Section>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Guardar e resgatar
// -----------------------------------------------------------------------------

const moveSchema = z.object({
  amountCents: z.number().int().positive('Informe um valor maior que zero.'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.'),
});

type MoveValues = z.infer<typeof moveSchema>;

function MoveForm({
  box,
  direction,
  onDone,
}: {
  box: SavingsBoxLine;
  direction: 'in' | 'out';
  onDone: (message: string) => void;
}) {
  const move = useSavingsMove(direction);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MoveValues>({
    resolver: zodResolver(moveSchema),
    defaultValues: { amountCents: 0, date: todaySaoPaulo() },
  });
  const date = useWatch({ control, name: 'date' });
  const dateMonth = /^\d{4}-\d{2}/.test(date) ? monthName(date.slice(0, 7)) : null;

  const onSubmit = handleSubmit(async (values) => {
    if (!box.id) return;
    setServerError(null);
    if (direction === 'out' && values.amountCents > box.balance_cents) {
      setServerError('O resgate é maior que o saldo da caixinha.');
      return;
    }
    try {
      await move.mutateAsync({ boxId: box.id, amountCents: values.amountCents, date: values.date });
      onDone(direction === 'in' ? 'Guardado' : 'Resgatado');
    } catch (error) {
      console.error(error);
      setServerError(savingsErrorMessage(error, 'Não deu para salvar. Confira a conexão e tente de novo.'));
    }
  });

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Text variant="caption">
        {box.name}
        {box.institution ? ` · ${box.institution}` : ''} · saldo {formatBRL(box.balance_cents)}
      </Text>
      <Controller
        control={control}
        name="amountCents"
        render={({ field, fieldState }) => (
          <MoneyField
            label={direction === 'in' ? 'Quanto guardar' : 'Quanto resgatar'}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      <Field
        label="Data"
        type="date"
        error={errors.date?.message}
        hint={
          dateMonth
            ? direction === 'in'
              ? `Conta como saída de ${dateMonth}.`
              : `Entra como Resgate em ${dateMonth}.`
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
        {direction === 'in' ? 'Guardar' : 'Resgatar'}
      </Button>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Criar e editar caixinha
// -----------------------------------------------------------------------------

const boxSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome.').max(60, 'Até 60 caracteres.'),
  institution: z.string().trim().max(60, 'Até 60 caracteres.'),
  /** 0 = sem meta. */
  goalCents: z.number().int().min(0),
  ownerId: z.string().min(1),
});

type BoxValues = z.infer<typeof boxSchema>;

function BoxForm({
  box,
  onDone,
}: {
  box: SavingsBoxLine | null;
  onDone: (message: string, deleted: boolean) => void;
}) {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const { members } = useHousehold();
  const save = useSaveSavingsBox();
  const remove = useDeleteSavingsBox();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BoxValues>({
    resolver: zodResolver(boxSchema),
    defaultValues: {
      name: box?.name ?? '',
      institution: box?.institution ?? '',
      goalCents: box?.goal_cents ?? 0,
      ownerId: box?.owner_id ?? me,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await save.mutateAsync({
        id: box?.id ?? undefined,
        values: {
          name: values.name.trim(),
          institution: values.institution.trim() || null,
          goal_cents: values.goalCents > 0 ? values.goalCents : null,
          owner_id: values.ownerId,
        },
      });
      onDone(box ? 'Caixinha alterada' : 'Caixinha criada', false);
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
    }
  });

  const onDelete = async () => {
    if (!box?.id) return;
    setServerError(null);
    try {
      await remove.mutateAsync(box.id);
      onDone('Caixinha excluída', true);
    } catch (error) {
      console.error(error);
      setServerError(savingsErrorMessage(error, 'Não deu para excluir. Tente de novo.'));
      setConfirmDelete(false);
    }
  };

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Field
        label="Nome"
        placeholder="Ex.: reserva, viagem"
        autoComplete="off"
        maxLength={60}
        error={errors.name?.message}
        {...register('name')}
      />
      <Field
        label="Instituição"
        placeholder="Ex.: Nubank, Inter"
        autoComplete="off"
        maxLength={60}
        error={errors.institution?.message}
        {...register('institution')}
      />
      <Controller
        control={control}
        name="goalCents"
        render={({ field }) => (
          <MoneyField
            label="Meta"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            hint="Deixe em R$ 0,00 para não ter meta."
          />
        )}
      />
      {members.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-[14px] leading-5 font-medium text-ink">De quem é</span>
          <Controller
            control={control}
            name="ownerId"
            render={({ field }) => (
              <Segmented
                label="De quem é"
                value={field.value}
                onChange={field.onChange}
                options={members.map((m) => ({ value: m.id ?? m.slug, label: m.name }))}
              />
            )}
          />
          <Text variant="caption">Guardar e resgatar passam pela conta dessa pessoa na conferência.</Text>
        </div>
      ) : null}

      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting}>
        {box ? 'Salvar alterações' : 'Criar caixinha'}
      </Button>

      {box ? (
        confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-card bg-sand p-4">
            <Text>
              Excluir “{box.name}”? Só dá para excluir com saldo zerado. O histórico continua nos lançamentos.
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
            Excluir caixinha
          </Button>
        )
      ) : null}
    </form>
  );
}
