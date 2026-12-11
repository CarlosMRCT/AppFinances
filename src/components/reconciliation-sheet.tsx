import { zodResolver } from '@hookform/resolvers/zod';
import { CheckSquareIcon, SquareIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { BottomSheet, Button, Card, Chip, EmptyState, Field, Money, MoneyInput, Row, Text, useToast } from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import {
  useReconciliation,
  useSaveReconciliation,
  useSetReconciled,
  type OtherCompetenceLine,
  type Reconciliation,
  type ReconciliationLine,
} from '@/hooks/use-reconciliation';
import { hapticConfirm } from '@/lib/haptics';
import { PAYMENT_LABELS } from '@/lib/labels';
import { formatBRL } from '@/lib/money';
import {
  addMonths,
  formatDateBR,
  formatDayMonth,
  isValidTime,
  maskDateInput,
  maskTimeInput,
  monthNameLower,
  nowTimeSaoPaulo,
  parseDateBR,
  splitSaoPauloTimestamp,
  todaySaoPaulo,
  toSaoPauloTimestamp,
  type MonthKey,
} from '@/lib/month';
import { colors, space } from '@/theme';

/**
 * Conferência com o banco, privada: o banco devolve sempre a de quem está logado,
 * qualquer que seja a visão escolhida no header. Saldo calculado, diferença e
 * projeção vêm prontos da RPC reconciliation.
 */
export function ReconciliationSheet({ open, month, onClose }: { open: boolean; month: MonthKey; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Conferência com o banco" scrollable>
      {open ? <ReconciliationBody month={month} /> : null}
    </BottomSheet>
  );
}

function ReconciliationBody({ month }: { month: MonthKey }) {
  const { me } = useHousehold();
  const query = useReconciliation(month);

  return (
    <View style={styles.body}>
      <Text color="inkSoft">{`Só você vê esta conferência. Conta de ${me.name} em ${monthNameLower(month)}.`}</Text>
      {query.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : query.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void query.refetch()}>
          Não deu para carregar a conferência. Confira a conexão.
        </EmptyState>
      ) : (
        <>
          <BalanceForm key={month} month={month} data={query.data} />
          <Result month={month} data={query.data} />
          <OtherCompetence month={month} lines={query.data.other_competence} />
          <Projection data={query.data} />
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Saldo inicial, saldo calculado e saldo do banco
// ---------------------------------------------------------------------------

const formSchema = z
  .object({
    openingCents: z.number().int().min(0),
    openingNegative: z.boolean(),
    bankCents: z.number().int().min(0),
    bankNegative: z.boolean(),
    bankInformed: z.boolean(),
    bankDateText: z.string(),
    bankTimeText: z.string(),
  })
  .refine((v) => !v.bankInformed || parseDateBR(v.bankDateText) !== null, {
    path: ['bankDateText'],
    message: 'Data inválida. Use DD/MM/AAAA.',
  })
  .refine((v) => !v.bankInformed || isValidTime(v.bankTimeText), {
    path: ['bankTimeText'],
    message: 'Hora inválida. Use HH:MM.',
  });
type FormValues = z.infer<typeof formSchema>;

function defaults(data: Reconciliation): FormValues {
  const opening = data.opening_cents ?? data.suggested_opening_cents ?? 0;
  const bank = data.bank_balance_cents ?? 0;
  const at = data.bank_balance_at ? splitSaoPauloTimestamp(data.bank_balance_at) : null;
  return {
    openingCents: Math.abs(opening),
    openingNegative: opening < 0,
    bankCents: Math.abs(bank),
    bankNegative: bank < 0,
    bankInformed: data.bank_balance_cents !== null,
    bankDateText: formatDateBR(at?.date ?? todaySaoPaulo()),
    bankTimeText: at?.time ?? nowTimeSaoPaulo(),
  };
}

function BalanceForm({ month, data }: { month: MonthKey; data: Reconciliation }) {
  const save = useSaveReconciliation();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const previousMonth = monthNameLower(addMonths(month, -1));

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaults(data) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const signed = (cents: number, negative: boolean) => (negative ? -cents : cents);
    try {
      await save.mutateAsync({
        month,
        openingCents: signed(values.openingCents, values.openingNegative),
        bankBalanceCents: values.bankInformed ? signed(values.bankCents, values.bankNegative) : null,
        bankBalanceAt: values.bankInformed
          ? toSaoPauloTimestamp(parseDateBR(values.bankDateText)!, values.bankTimeText)
          : null,
      });
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show('Conferência salva');
    reset(values);
  };

  const suggestionText = !data.opening_informed
    ? data.suggested_opening_cents !== null
      ? `Sugerido: saldo calculado no fim de ${previousMonth}. Confira com o extrato antes de salvar.`
      : `Informe quanto havia na conta no começo de ${monthNameLower(month)}.`
    : null;

  return (
    <View style={styles.body}>
      <View style={styles.group}>
        <Controller
          control={control}
          name="openingCents"
          render={({ field }) => (
            <MoneyInput inSheet label="Saldo inicial da conta" value={field.value} onChange={field.onChange} />
          )}
        />
        <Controller
          control={control}
          name="openingNegative"
          render={({ field }) => (
            <View style={styles.chips}>
              <Chip label="Saldo negativo" selected={field.value} onPress={() => field.onChange(!field.value)} />
            </View>
          )}
        />
        {suggestionText ? (
          <Text variant="caption" color={data.suggested_opening_cents !== null ? 'ochre' : 'inkSoft'}>
            {suggestionText}
          </Text>
        ) : null}
      </View>

      <Card flush>
        <StatementRow
          label="Saldo inicial"
          cents={data.opening_informed ? data.opening_cents : null}
          emptyLabel="não informado"
        />
        <StatementRow label="Entradas realizadas" cents={data.income_cents} plus />
        <StatementRow label="Saídas realizadas" cents={-data.outflow_cents} />
        <View style={styles.totalRow}>
          <Text variant="label">Saldo calculado</Text>
          <Money cents={data.calculated_cents} tone="neutral" />
        </View>
      </Card>

      <View style={styles.group}>
        <Controller
          control={control}
          name="bankCents"
          render={({ field }) => (
            <MoneyInput
              inSheet
              label="Saldo no app do banco"
              value={field.value}
              onChange={(cents) => {
                field.onChange(cents);
                setValue('bankInformed', true, { shouldDirty: true });
              }}
            />
          )}
        />
        <Controller
          control={control}
          name="bankNegative"
          render={({ field }) => (
            <View style={styles.chips}>
              <Chip
                label="Saldo negativo"
                selected={field.value}
                onPress={() => {
                  field.onChange(!field.value);
                  setValue('bankInformed', true, { shouldDirty: true });
                }}
              />
            </View>
          )}
        />
        <View style={styles.dateTime}>
          <View style={styles.flex}>
            <Controller
              control={control}
              name="bankDateText"
              render={({ field }) => (
                <Field
                  inSheet
                  label="Visto em"
                  placeholder="DD/MM/AAAA"
                  keyboardType="number-pad"
                  maxLength={10}
                  value={field.value}
                  onChangeText={(text) => field.onChange(maskDateInput(text))}
                  error={errors.bankDateText?.message}
                />
              )}
            />
          </View>
          <View style={styles.time}>
            <Controller
              control={control}
              name="bankTimeText"
              render={({ field }) => (
                <Field
                  inSheet
                  label="Às"
                  placeholder="HH:MM"
                  keyboardType="number-pad"
                  maxLength={5}
                  value={field.value}
                  onChangeText={(text) => field.onChange(maskTimeInput(text))}
                  error={errors.bankTimeText?.message}
                />
              )}
            />
          </View>
        </View>
        <View style={styles.chips}>
          <Chip
            label="Agora"
            onPress={() => {
              setValue('bankDateText', formatDateBR(todaySaoPaulo()), { shouldDirty: true });
              setValue('bankTimeText', nowTimeSaoPaulo(), { shouldDirty: true });
            }}
          />
        </View>
      </View>

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      {isDirty ? (
        <Text variant="caption" color="inkSoft">
          Salve para recalcular a diferença.
        </Text>
      ) : null}
      <Button title="Salvar conferência" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
    </View>
  );
}

function StatementRow({
  label,
  cents,
  plus,
  emptyLabel,
}: {
  label: string;
  cents: number | null;
  plus?: boolean;
  emptyLabel?: string;
}) {
  return (
    <Row
      title={label}
      trailing={
        cents === null ? (
          <Text variant="caption" color="inkSoft">
            {emptyLabel}
          </Text>
        ) : (
          <Money cents={cents} tone="neutral" showPlus={plus} />
        )
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Diferença: tudo certo ou lista do que falta conferir
// ---------------------------------------------------------------------------

function Result({ month, data }: { month: MonthKey; data: Reconciliation }) {
  const setReconciled = useSetReconciled(month);
  // Marcados nesta abertura continuam na lista, para dar para desmarcar um toque errado.
  const [touched, setTouched] = useState<Set<string>>(() => new Set());

  if (data.difference_cents === null) {
    return (
      <EmptyState>
        Abra o app do banco, copie o saldo e salve aqui. O app compara com o saldo calculado.
      </EmptyState>
    );
  }

  const checkedAt = data.bank_balance_at ? splitSaoPauloTimestamp(data.bank_balance_at) : null;
  if (data.checked) {
    return (
      <Card tone="sand" style={styles.group}>
        <Text variant="heading" color="forest">
          Tudo certo com o banco
        </Text>
        {checkedAt ? (
          <Text variant="caption" color="inkSoft">
            {`Saldo conferido em ${formatDayMonth(checkedAt.date)} às ${checkedAt.time}.`}
          </Text>
        ) : null}
      </Card>
    );
  }

  const pending = data.lines.filter((l) => !l.reconciled || touched.has(l.id));
  const remaining = data.lines.filter((l) => !l.reconciled).length;
  const toggle = (line: ReconciliationLine) => {
    setTouched((prev) => new Set(prev).add(line.id));
    setReconciled.mutate({ id: line.id, reconciled: !line.reconciled });
  };

  return (
    <View style={styles.body}>
      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          Diferença
        </Text>
        <Money cents={data.difference_cents} tone="neutral" style={styles.difference} />
        <Text variant="caption" color="inkSoft">
          {data.difference_cents > 0
            ? `O banco mostra ${formatBRL(data.difference_cents)} a mais que o app: pode ser uma entrada não lançada ou uma saída lançada a mais.`
            : `O banco mostra ${formatBRL(-data.difference_cents)} a menos que o app: pode ser uma saída não lançada ou uma entrada que ainda não caiu.`}
        </Text>
      </View>

      <View style={styles.group}>
        <Text variant="heading">{`Ainda não conferidos (${remaining})`}</Text>
        <Text variant="caption" color="inkSoft">
          Marque o que já aparece no extrato. O que sobrar sem marca é por onde começar a procurar.
        </Text>
        {pending.length === 0 ? (
          <EmptyState>
            Todos os lançamentos do mês já batem com o extrato. A diferença deve ser algo que ainda não foi lançado no app.
          </EmptyState>
        ) : (
          <Card flush>
            {pending.map((line, index) => (
              <Row
                key={line.id}
                last={index === pending.length - 1}
                leading={
                  line.reconciled ? (
                    <CheckSquareIcon size={22} color={colors.forest} />
                  ) : (
                    <SquareIcon size={22} color={colors.inkSoft} />
                  )
                }
                title={line.description}
                subtitle={[
                  formatDateBR(line.date),
                  line.payment_method === 'credit' ? 'fatura do cartão' : PAYMENT_LABELS[line.payment_method],
                ].join(' · ')}
                trailing={<Money cents={line.signed_cents} tone="neutral" showPlus />}
                onPress={() => toggle(line)}
                accessibilityLabel={`${line.description}, ${formatBRL(line.signed_cents)}, ${line.reconciled ? 'conferido' : 'não conferido'}. Tocar para ${line.reconciled ? 'desmarcar' : 'marcar'}`}
              />
            ))}
          </Card>
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Competência diferente da data
// ---------------------------------------------------------------------------

function OtherCompetence({ month, lines }: { month: MonthKey; lines: OtherCompetenceLine[] }) {
  if (lines.length === 0) return null;
  const here = lines.filter((l) => l.counts_here);
  const elsewhere = lines.filter((l) => !l.counts_here);
  const name = monthNameLower(month);

  const list = (items: OtherCompetenceLine[]) => (
    <Card flush>
      {items.map((line, index) => (
        <Row
          key={line.id}
          last={index === items.length - 1}
          title={line.description}
          subtitle={[
            `data ${formatDateBR(line.date)}`,
            `conta em ${monthNameLower(line.competence_month)}`,
            line.status === 'planned' ? 'previsto' : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          trailing={
            <Money cents={line.signed_cents} tone={line.status === 'planned' ? 'expected' : 'neutral'} showPlus />
          }
        />
      ))}
    </Card>
  );

  return (
    <View style={styles.group}>
      <Text variant="heading">Mês diferente da data</Text>
      <Text variant="caption" color="inkSoft">
        {`Contam no mês de competência, não no mês em que caíram. No extrato do banco aparecem na data.`}
      </Text>
      {here.length > 0 ? (
        <>
          <Text variant="label" color="inkSoft">{`Contam em ${name}, com data em outro mês`}</Text>
          {list(here)}
        </>
      ) : null}
      {elsewhere.length > 0 ? (
        <>
          <Text variant="label" color="inkSoft">{`Caíram em ${name}, mas contam em outro mês`}</Text>
          {list(elsewhere)}
        </>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Projeção até o fim do mês
// ---------------------------------------------------------------------------

function Projection({ data }: { data: Reconciliation }) {
  return (
    <View style={styles.group}>
      <Text variant="heading">Até o fim do mês</Text>
      <Card flush>
        <StatementRow label="Saldo calculado" cents={data.calculated_cents} />
        <StatementRow label="Entradas previstas" cents={data.planned_in_cents} plus />
        <StatementRow label="Saídas previstas" cents={-data.planned_out_cents} />
        <View style={styles.totalRow}>
          <Text variant="label">Projeção</Text>
          <Money cents={data.projection_cents} tone="auto" />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[5] },
  group: { gap: space[2] },
  loading: { paddingVertical: space[6] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  dateTime: { flexDirection: 'row', gap: space[3] },
  time: { width: 96 },
  flex: { flex: 1 },
  difference: { textAlign: 'left', fontSize: 24, lineHeight: 32, color: colors.terracotta },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.sand,
  },
});
