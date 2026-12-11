import { zodResolver } from '@hookform/resolvers/zod';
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
  Sheet,
  Text,
  useToast,
} from '@/components/ui';
import {
  useDebtsOverview,
  useDeleteDebt,
  useSaveDebt,
  useSetDebtStatus,
  type Debt,
  type DebtsOverview,
  type ReliefMonth,
} from '@/lib/debts';
import { formatBRL } from '@/lib/money';
import { COUPLE, memberById, type Person } from '@/lib/household';
import { currentMonth, formatMonthShort, isMonthKey, monthName } from '@/lib/month';
import { useAuth } from '@/providers/auth-provider';

/** "2026-05" -> "maio/2026" */
function monthSlashYear(month: string): string {
  return `${monthName(month)}/${month.slice(0, 4)}`;
}

/** Dívidas e "Quando as parcelas acabam", na visão do header. */
export function DebtsAndRelief({ personId, members }: { personId: string | null; members: Person[] }) {
  const overview = useDebtsOverview(personId);

  if (overview.isPending) {
    return (
      <Section label="Dívidas">
        <Text tone="soft">Carregando…</Text>
      </Section>
    );
  }
  if (overview.isError) {
    return (
      <Section label="Dívidas">
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={() => void overview.refetch()}>
              Tentar de novo
            </Button>
          }>
          Não deu para carregar as dívidas.
        </EmptyState>
      </Section>
    );
  }
  return (
    <>
      <DebtsSection data={overview.data} personId={personId} members={members} />
      <ReliefSection timeline={overview.data.timeline} showOwner={personId === null} members={members} />
    </>
  );
}

function DebtsSection({ data, personId, members }: { data: DebtsOverview; personId: string | null; members: Person[] }) {
  const [editing, setEditing] = useState<Debt | 'new' | null>(null);
  const active = data.debts.filter((d) => d.status === 'active');
  const paid = data.debts.filter((d) => d.status === 'paid');

  return (
    <Section
      label="Dívidas"
      aside={
        <Button variant="text" size="sm" onClick={() => setEditing('new')}>
          Anotar dívida
        </Button>
      }>
      {data.debts.length === 0 ? (
        <EmptyState>
          Nenhuma dívida anotada. Coloque aqui empréstimos e acordos que se pagam por mês fora do cartão.
        </EmptyState>
      ) : (
        <RowList>
          {active.map((d) => (
            <Row
              key={d.id}
              onClick={() => setEditing(d)}
              leading={personId === null ? <Avatar person={memberById(members, d.owner_id) ?? COUPLE} /> : undefined}
              title={d.name}
              subtitle={`${d.paid_count} de ${d.installments} pagas · até ${formatMonthShort(d.last_month)}`}
              trailing={<Money cents={d.remaining_cents} tone="neutral" />}
              trailingCaption="falta"
            />
          ))}
          {paid.map((d) => (
            <Row
              key={d.id}
              onClick={() => setEditing(d)}
              leading={
                personId === null ? (
                  <Avatar person={memberById(members, d.owner_id) ?? COUPLE} className="opacity-60" />
                ) : undefined
              }
              title={
                <span className="text-ink-soft">
                  {d.name}
                  {d.paid_month ? ` · quitado em ${monthSlashYear(d.paid_month)}` : ' · quitado'}
                </span>
              }
            />
          ))}
        </RowList>
      )}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? 'Anotar dívida' : (editing?.name ?? 'Dívida')}>
        {editing ? (
          <DebtForm
            key={editing === 'new' ? 'new' : editing.id}
            debt={editing === 'new' ? null : editing}
            defaultOwner={personId}
            members={members}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
    </Section>
  );
}

const schema = z
  .object({
    name: z.string().trim().min(1, 'Dê um nome, ex.: Empréstimo pessoal.').max(60, 'Até 60 caracteres.'),
    ownerId: z.string().min(1),
    totalCents: z.number().int().positive('Informe o total.'),
    installmentCents: z.number().int().positive('Informe o valor da parcela.'),
    installments: z
      .number({ error: 'Informe quantas parcelas.' })
      .int('Use um número inteiro.')
      .min(1, 'Pelo menos 1.')
      .max(360, 'No máximo 360.'),
    firstMonth: z.string().refine((v) => isMonthKey(v), 'Escolha o mês da 1ª parcela.'),
  })
  .refine((v) => v.installmentCents <= v.totalCents, {
    path: ['installmentCents'],
    message: 'A parcela não pode ser maior que o total.',
  });

type DebtFormValues = z.infer<typeof schema>;

function DebtForm({
  debt,
  defaultOwner,
  members,
  onDone,
}: {
  debt: Debt | null;
  defaultOwner: string | null;
  members: Person[];
  onDone: () => void;
}) {
  const { session } = useAuth();
  const save = useSaveDebt();
  const setStatus = useSetDebtStatus();
  const remove = useDeleteDebt();
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DebtFormValues>({
    resolver: zodResolver(schema),
    defaultValues: debt
      ? {
          name: debt.name,
          ownerId: debt.owner_id,
          totalCents: debt.total_cents,
          installmentCents: debt.installment_cents,
          installments: debt.installments,
          firstMonth: debt.first_month,
        }
      : {
          name: '',
          ownerId: defaultOwner ?? session?.user.id ?? '',
          totalCents: 0,
          installmentCents: 0,
          installments: 12,
          firstMonth: currentMonth(),
        },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await save.mutateAsync({
        id: debt?.id,
        values: {
          owner_id: v.ownerId,
          name: v.name.trim(),
          total_cents: v.totalCents,
          installment_cents: v.installmentCents,
          installments: v.installments,
          first_month: v.firstMonth,
        },
      });
      toast(debt ? 'Dívida alterada' : 'Dívida anotada');
      onDone();
    } catch (e) {
      console.error(e);
      setError('Não deu para salvar. Tente de novo.');
    }
  });

  const toggleStatus = async () => {
    if (!debt) return;
    try {
      await setStatus.mutateAsync({ id: debt.id, status: debt.status === 'paid' ? 'active' : 'paid' });
      toast(debt.status === 'paid' ? 'Voltou para ativa' : 'Marcada como quitada');
      onDone();
    } catch (e) {
      console.error(e);
      setError('Não deu para alterar. Tente de novo.');
    }
  };

  const destroy = async () => {
    if (!debt) return;
    try {
      await remove.mutateAsync(debt.id);
      toast('Dívida excluída');
      onDone();
    } catch (e) {
      console.error(e);
      setError('Não deu para excluir. Tente de novo.');
    }
  };

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Field label="Nome" placeholder="Ex.: Empréstimo pessoal" maxLength={60} error={errors.name?.message} {...register('name')} />
      {members.length > 1 ? (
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
        </div>
      ) : null}
      <Controller
        control={control}
        name="totalCents"
        render={({ field, fieldState }) => (
          <MoneyField label="Total" value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={control}
          name="installmentCents"
          render={({ field, fieldState }) => (
            <MoneyField label="Parcela" value={field.value} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
          )}
        />
        <Field
          label="Parcelas"
          type="number"
          inputMode="numeric"
          min={1}
          max={360}
          error={errors.installments?.message}
          {...register('installments', { valueAsNumber: true })}
        />
      </div>
      <Field label="1ª parcela" type="month" placeholder="AAAA-MM" error={errors.firstMonth?.message} {...register('firstMonth')} />

      {error ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {error}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting}>
        {debt ? 'Salvar alterações' : 'Anotar'}
      </Button>

      {debt ? (
        <>
          <Button variant="secondary" block loading={setStatus.isPending} onClick={() => void toggleStatus()}>
            {debt.status === 'paid' ? 'Voltar para ativa' : 'Marcar como quitada'}
          </Button>
          {confirming ? (
            <div className="flex flex-col gap-2 rounded-card bg-sand p-3">
              <Text>Excluir “{debt.name}”? Não dá para desfazer.</Text>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  className="flex-1 border-terracotta text-terracotta"
                  loading={remove.isPending}
                  onClick={() => void destroy()}>
                  Excluir
                </Button>
                <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>
                  Manter
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="text" className="self-center text-terracotta" onClick={() => setConfirming(true)}>
              Excluir
            </Button>
          )}
        </>
      ) : null}
    </form>
  );
}

/**
 * "Quando as parcelas acabam": por mês, o que termina e quanto deixa de sair.
 * Parcela de terceiro (Mãe) aparece com a etiqueta dela e não entra no alívio.
 */
function ReliefSection({
  timeline,
  showOwner,
  members,
}: {
  timeline: ReliefMonth[];
  showOwner: boolean;
  members: Person[];
}) {
  return (
    <Section label="Quando as parcelas acabam">
      {timeline.length === 0 ? (
        <EmptyState>
          Nenhuma parcela acabando pela frente. Dívidas anotadas e compras parceladas no cartão aparecem aqui no mês da
          última parcela.
        </EmptyState>
      ) : (
        <ol className="flex flex-col gap-4">
          {timeline.map((m) => (
            <li key={m.month} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <span className="text-[13px] leading-5 font-medium text-ink">{formatMonthShort(m.month)}</span>
                {m.relief_cents > 0 ? (
                  <span className="text-[13px] leading-5 text-forest">
                    libera <span className="tabular">{formatBRL(m.relief_cents)}</span>/mês
                  </span>
                ) : null}
              </div>
              <RowList>
                {m.items.map((item) => {
                  const tag = item.third_party_name
                    ? { name: item.third_party_name, tone: 'ochre' as const }
                    : showOwner
                      ? (memberById(members, item.owner_id) ?? COUPLE)
                      : null;
                  return (
                    <Row
                      key={`${item.source}-${item.id}`}
                      leading={tag ? <Avatar person={tag} /> : undefined}
                      title={`${item.label} (${item.installments}/${item.installments})`}
                      subtitle={
                        item.third_party_name
                          ? `Parcela de ${item.third_party_name} · não conta como alívio`
                          : item.source === 'card'
                            ? 'Fim do parcelamento no cartão'
                            : 'Fim da dívida'
                      }
                      trailing={
                        <Money
                          cents={item.amount_cents}
                          tone="neutral"
                          className={item.counts ? undefined : 'text-ink-soft'}
                        />
                      }
                      trailingCaption="/mês"
                    />
                  );
                })}
              </RowList>
            </li>
          ))}
        </ol>
      )}
      {timeline.length > 0 && timeline[0]?.month === currentMonth() ? (
        <Text variant="caption">O mês atual é o da última parcela; o alívio aparece no mês seguinte.</Text>
      ) : null}
    </Section>
  );
}
