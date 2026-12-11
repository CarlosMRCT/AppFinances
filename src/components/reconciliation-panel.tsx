import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, EmptyState, Field, Money, MoneyField, RowList, Section, Text, useToast } from '@/components/ui';
import { PAYMENT_LABEL } from '@/lib/ledger';
import { formatBRL } from '@/lib/money';
import { addMonths, formatDayLong, monthName, type MonthKey } from '@/lib/month';
import {
  useAccountLines,
  useReconciliation,
  useSaveReconciliation,
  useSetReconciled,
  type AccountLine,
  type Reconciliation,
} from '@/lib/reconciliation';

// O Brasil não tem horário de verão desde 2019: São Paulo é sempre UTC-3.
const SP_OFFSET_MS = -3 * 60 * 60 * 1000;

/** ISO -> "2026-12-11T14:30" no horário de São Paulo (para input datetime-local). */
function toLocalInput(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(d.getTime() + SP_OFFSET_MS).toISOString().slice(0, 16);
}

/** "2026-12-11T14:30" (São Paulo) -> ISO com fuso. */
function fromLocalInput(value: string): string {
  return `${value}:00-03:00`;
}

const TIME_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

function formatSeenAt(iso: string): string {
  const day = toLocalInput(iso).slice(0, 10);
  return `${formatDayLong(day)}, às ${TIME_FORMAT.format(new Date(iso))}`;
}

const schema = z.object({
  openingCents: z.number().int().min(0),
  openingNegative: z.boolean(),
  bankFilled: z.boolean(),
  bankCents: z.number().int().min(0),
  bankNegative: z.boolean(),
  bankAt: z.string(),
});

type FormValues = z.infer<typeof schema>;

function defaults(rec: Reconciliation): FormValues {
  const opening = rec.opening_balance_cents ?? rec.suggested_opening_cents ?? 0;
  const bank = rec.bank_balance_cents;
  return {
    openingCents: Math.abs(opening),
    openingNegative: opening < 0,
    bankFilled: bank !== null,
    bankCents: Math.abs(bank ?? 0),
    bankNegative: (bank ?? 0) < 0,
    bankAt: toLocalInput(rec.bank_balance_at ?? new Date()),
  };
}

/**
 * Conferência do mês de quem está logado: saldo inicial, saldo calculado,
 * saldo do banco, diferença, lançamentos ainda não conferidos, lançamentos com
 * competência em outro mês e projeção até o fim do mês.
 */
export function ReconciliationPanel({ month }: { month: MonthKey }) {
  const rec = useReconciliation(month);
  const lines = useAccountLines(month);

  if (rec.isPending || lines.isPending) return <Text tone="soft">Carregando…</Text>;
  if (rec.isError || lines.isError) {
    return (
      <EmptyState
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void rec.refetch();
              void lines.refetch();
            }}>
            Tentar de novo
          </Button>
        }>
        Não deu para carregar a conferência. Confira a conexão.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Text variant="caption">
        Só você vê a sua conferência. Entram os lançamentos que passam pela sua conta em {monthName(month)}: o que você
        pagou ou recebeu, menos dinheiro vivo.
      </Text>
      {/* Remonta o formulário quando o que está gravado muda (ex.: depois de salvar). */}
      <BalanceForm
        key={`${rec.data.opening_balance_cents}-${rec.data.bank_balance_cents}-${rec.data.bank_balance_at}`}
        month={month}
        rec={rec.data}
      />
      {rec.data.has_record ? <Result month={month} rec={rec.data} lines={lines.data} /> : null}
      <OffMonthSection month={month} lines={lines.data} />
      <ProjectionSection month={month} rec={rec.data} />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Saldo inicial e saldo do banco
// -----------------------------------------------------------------------------

function SignToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-[14px] leading-5 text-ink-soft">
      <input
        type="checkbox"
        className="size-4 accent-terracotta"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function BalanceForm({ month, rec }: { month: MonthKey; rec: Reconciliation }) {
  const save = useSaveReconciliation();
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const previous = monthName(addMonths(month, -1));

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults(rec) });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const opening = values.openingNegative ? -values.openingCents : values.openingCents;
    const bank = values.bankFilled ? (values.bankNegative ? -values.bankCents : values.bankCents) : null;
    try {
      await save.mutateAsync({
        month,
        openingCents: opening,
        bankCents: bank,
        bankAt: bank === null || !values.bankAt ? null : fromLocalInput(values.bankAt),
      });
      toast('Conferência salva');
    } catch (error) {
      console.error(error);
      setServerError('Não deu para salvar. Confira a conexão e tente de novo.');
    }
  });

  const suggestion = rec.suggested_opening_cents;
  const openingHint = rec.has_record
    ? undefined
    : suggestion !== null
      ? `Sugestão: saldo final calculado de ${previous}.`
      : `Quanto tinha na conta no começo de ${monthName(month)}.`;

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Controller
          control={control}
          name="openingCents"
          render={({ field }) => (
            <MoneyField
              label={`Saldo inicial de ${monthName(month)}`}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              hint={openingHint}
            />
          )}
        />
        <Controller
          control={control}
          name="openingNegative"
          render={({ field }) => <SignToggle label="Saldo negativo" checked={field.value} onChange={field.onChange} />}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Controller
          control={control}
          name="bankCents"
          render={({ field }) => (
            <MoneyField
              label="Saldo no app do banco"
              value={field.value}
              onChange={(cents) => {
                field.onChange(cents);
                setValue('bankFilled', true);
              }}
              onBlur={field.onBlur}
            />
          )}
        />
        <Controller
          control={control}
          name="bankNegative"
          render={({ field }) => (
            <SignToggle
              label="Saldo negativo"
              checked={field.value}
              onChange={(v) => {
                field.onChange(v);
                setValue('bankFilled', true);
              }}
            />
          )}
        />
      </div>

      <Field
        label="Visto no banco em"
        type="datetime-local"
        error={errors.bankAt?.message}
        hint="Data e hora em que você olhou o saldo."
        {...register('bankAt', { onChange: () => setValue('bankFilled', true) })}
      />

      {serverError ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {serverError}
        </p>
      ) : null}

      <Button type="submit" block loading={isSubmitting}>
        {rec.has_record ? 'Salvar' : 'Começar a conferência'}
      </Button>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Resultado: calculado x banco
// -----------------------------------------------------------------------------

function Line({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2">
      <span className={strong ? 'text-[15px] leading-6 font-medium text-ink' : 'text-[15px] leading-6 text-ink-soft'}>
        {label}
      </span>
      {children}
    </div>
  );
}

function Result({ month, rec, lines }: { month: MonthKey; rec: Reconciliation; lines: AccountLine[] }) {
  const diff = rec.difference_cents;
  return (
    <Section label="Calculado x banco">
      <RowList>
        <div className="py-2">
          <Line label="Saldo inicial">
            <Money cents={rec.opening_balance_cents ?? 0} tone="neutral" />
          </Line>
          <Line label="Entradas realizadas">
            <Money cents={rec.income_cents} tone="auto" signed />
          </Line>
          <Line label="Saídas realizadas">
            <Money cents={-rec.expense_cents} tone="auto" />
          </Line>
          <Line label="Saldo calculado" strong>
            <Money cents={rec.calculated_cents ?? 0} tone="neutral" />
          </Line>
        </div>
        <div className="py-2">
          <Line label="Saldo no banco">
            {rec.bank_balance_cents !== null ? (
              <Money cents={rec.bank_balance_cents} tone="neutral" />
            ) : (
              <span className="text-[13px] leading-5 text-ink-soft">não informado</span>
            )}
          </Line>
          {rec.bank_balance_at ? (
            <p className="px-4 pb-1 text-[13px] leading-5 text-ink-soft first-letter:uppercase">
              {formatSeenAt(rec.bank_balance_at)}
            </p>
          ) : null}
        </div>
      </RowList>

      {diff === null ? null : diff === 0 ? (
        <p className="text-[15px] leading-6 font-medium text-forest">Tudo certo com o banco</p>
      ) : (
        <>
          <div>
            <p className="text-[15px] leading-6 text-ink">
              Diferença{' '}
              <span className="tabular font-medium whitespace-nowrap text-terracotta">{formatBRL(Math.abs(diff))}</span>
            </p>
            <Text variant="caption">
              {diff > 0
                ? 'O banco tem mais do que o app: falta lançar alguma entrada, ou há uma saída lançada que não aconteceu.'
                : 'O banco tem menos do que o app: falta lançar alguma saída, ou há uma entrada lançada que não caiu.'}
            </Text>
          </div>
          <UnreconciledList month={month} lines={lines} rec={rec} />
        </>
      )}
    </Section>
  );
}

function lineSubtitle(line: AccountLine): string {
  return [formatDayLong(line.date), line.category_name, PAYMENT_LABEL[line.payment_method]].filter(Boolean).join(' · ');
}

function UnreconciledList({ month, lines, rec }: { month: MonthKey; lines: AccountLine[]; rec: Reconciliation }) {
  const setReconciled = useSetReconciled();
  const { toast } = useToast();
  // Os marcados agora continuam na lista até fechar, para dar para desmarcar.
  const [touched, setTouched] = useState<Set<string>>(() => new Set());

  const pending = lines.filter((l) => l.counts_in_month && l.status === 'done' && (!l.reconciled || touched.has(l.id)));

  const toggle = async (line: AccountLine, reconciled: boolean) => {
    setTouched((prev) => new Set(prev).add(line.id));
    try {
      await setReconciled.mutateAsync({ id: line.id, reconciled });
    } catch (error) {
      console.error(error);
      toast('Não deu para marcar. Tente de novo.');
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] leading-6 font-medium text-ink">Ainda não conferidos</span>
        <span className="tabular text-[13px] leading-5 text-ink-soft">
          {rec.reconciled_count} de {rec.done_count} conferidos
        </span>
      </div>
      <Text variant="caption">
        Marque cada lançamento que aparece no extrato de {monthName(month)}. O que sobrar sem marcar é onde procurar.
      </Text>
      {pending.length === 0 ? (
        <EmptyState>
          Todos os lançamentos realizados já foram conferidos. A diferença vem de algo que ainda não foi lançado no app.
        </EmptyState>
      ) : (
        <RowList>
          {pending.map((line) => (
            <label
              key={line.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-sand">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-forest"
                checked={line.reconciled}
                onChange={(e) => void toggle(line, e.target.checked)}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-6 text-ink">{line.description}</span>
                <span className="block truncate text-[13px] leading-5 text-ink-soft first-letter:uppercase">
                  {lineSubtitle(line)}
                </span>
              </span>
              <Money cents={line.signed_cents} tone={line.signed_cents > 0 ? 'auto' : 'neutral'} signed />
            </label>
          ))}
        </RowList>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Competência em outro mês
// -----------------------------------------------------------------------------

function OffMonthSection({ month, lines }: { month: MonthKey; lines: AccountLine[] }) {
  const off = lines.filter((l) => l.off_month && l.status === 'done');
  if (off.length === 0) return null;
  const mes = monthName(month);

  return (
    <Section label="Competência em outro mês">
      <Text variant="caption">
        Lançamentos com a data num mês e a competência em outro. Contam no mês de competência: no extrato aparecem no
        mês da data.
      </Text>
      <RowList>
        {off.map((line) => (
          <div key={line.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] leading-6 text-ink">{line.description}</span>
              <span className="block truncate text-[13px] leading-5 text-ink-soft first-letter:uppercase">
                {formatDayLong(line.date)}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <Money cents={line.signed_cents} tone={line.signed_cents > 0 ? 'auto' : 'neutral'} signed />
              <span className="text-[13px] leading-5 text-ink-soft">
                {line.counts_in_month ? `conta em ${mes}` : `conta em ${monthName(line.competence_month)}`}
              </span>
            </span>
          </div>
        ))}
      </RowList>
    </Section>
  );
}

// -----------------------------------------------------------------------------
// Projeção
// -----------------------------------------------------------------------------

function ProjectionSection({ month, rec }: { month: MonthKey; rec: Reconciliation }) {
  return (
    <Section label="Até o fim do mês">
      {rec.projection_cents === null ? (
        <EmptyState>Informe o saldo inicial para ver como a conta deve fechar {monthName(month)}.</EmptyState>
      ) : (
        <RowList>
          <div className="py-2">
            <Line label="Saldo calculado">
              <Money cents={rec.calculated_cents ?? 0} tone="neutral" />
            </Line>
            <Line label="Entradas previstas">
              <Money cents={rec.planned_income_cents} tone="planned" signed />
            </Line>
            <Line label="Saídas previstas">
              <Money cents={-rec.planned_expense_cents} tone="planned" />
            </Line>
            <Line label="Projeção" strong>
              <Money cents={rec.projection_cents} tone="auto" />
            </Line>
          </div>
        </RowList>
      )}
    </Section>
  );
}
