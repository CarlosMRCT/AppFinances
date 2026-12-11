import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CaretLeftIcon, CaretRightIcon } from 'phosphor-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { PendingAttachments, TransactionAttachments, attachmentIcon } from '@/components/attachments';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  MoneyInput,
  Row,
  Segmented,
  Text,
  useToast,
} from '@/components/ui';
import { attachmentKeys, linkAttachment, uploadAttachment, type Attachment } from '@/hooks/use-attachments';
import { useHousehold, type Member } from '@/hooks/use-household';
import {
  fetchSavingsBoxId,
  useCategories,
  useDescriptionSuggestions,
  useSaveTransaction,
  type DescriptionSuggestion,
  type Transaction,
} from '@/hooks/use-month-data';
import type { LocalFile } from '@/lib/attachments';
import { hapticConfirm } from '@/lib/haptics';
import { PAYMENT_LABELS } from '@/lib/labels';
import {
  addDays,
  addMonths,
  formatDateBR,
  formatMonth,
  maskDateInput,
  monthNameLower,
  parseDateBR,
  todaySaoPaulo,
} from '@/lib/month';
import { colors, space } from '@/theme';
import type { Enums, TablesInsert } from '@/types/database';

/**
 * new: lançamento em branco (attachment: documento de "A classificar" que vira este lançamento).
 * edit: altera o existente. duplicate: novo com os dados de outro, data de hoje.
 */
export type LaunchPayload =
  | { mode: 'new'; attachment?: Attachment }
  | { mode: 'edit' | 'duplicate'; transaction: Transaction };

type Direction = 'out' | 'in';
type Whose = 'me' | 'partner' | 'couple';
type Payer = 'me' | 'partner';
type Method = Enums<'payment_method'>;

/** Formas de pagamento oferecidas no lançamento rápido. "cash" só aparece ao editar um antigo. */
const QUICK_METHODS: Method[] = ['debit', 'pix', 'credit', 'savings'];

const schema = z
  .object({
    direction: z.enum(['out', 'in']),
    whose: z.enum(['me', 'partner', 'couple']),
    payer: z.enum(['me', 'partner']),
    mySharePct: z.number().int().min(0, 'Entre 0 e 100.').max(100, 'Entre 0 e 100.'),
    description: z.string().trim().min(1, 'Descreva o lançamento.').max(200, 'Máximo de 200 caracteres.'),
    amountCents: z.number().int().positive('Informe o valor.'),
    method: z.enum(['debit', 'pix', 'credit', 'savings', 'cash']),
    status: z.enum(['done', 'planned']),
    dateText: z.string().refine((t) => parseDateBR(t) !== null, 'Data inválida. Use DD/MM/AAAA.'),
    /** Mês de competência quando é diferente do mês da data (YYYY-MM). Nulo = mês da data. */
    competence: z.string().nullable(),
    categoryId: z.string().nullable(),
    isRefund: z.boolean(),
  })
  .refine((v) => v.method !== 'credit', {
    path: ['method'],
    message: 'Compra no crédito vai pelo fluxo do cartão.',
  });
type FormValues = z.infer<typeof schema>;

function kindOf(direction: Direction, method: Method): Enums<'transaction_kind'> {
  if (method === 'savings') return direction === 'out' ? 'savings_in' : 'savings_out';
  return direction === 'out' ? 'expense' : 'income';
}

function defaultValues(payload: LaunchPayload, me: Member): FormValues {
  const today = formatDateBR(todaySaoPaulo());
  if (payload.mode === 'new') {
    return {
      // Contracheque costuma virar entrada (salário).
      direction: payload.attachment?.kind === 'payslip' ? 'in' : 'out',
      whose: 'me',
      payer: 'me',
      mySharePct: 50,
      description: '',
      amountCents: 0,
      method: 'debit',
      status: 'done',
      dateText: today,
      competence: null,
      categoryId: null,
      isRefund: false,
    };
  }
  const t = payload.transaction;
  const shared = t.scope === 'shared';
  const ownerIsMe = t.owner_id === me.id;
  const ownerPct = t.owner_share_pct ?? 50;
  return {
    direction: t.kind === 'income' || t.kind === 'savings_out' ? 'in' : 'out',
    whose: shared ? 'couple' : ownerIsMe ? 'me' : 'partner',
    payer: !shared || (t.paid_by ?? t.owner_id) === me.id ? 'me' : 'partner',
    mySharePct: shared ? (ownerIsMe ? ownerPct : 100 - ownerPct) : 50,
    description: t.description,
    amountCents: t.amount_cents,
    method: t.kind === 'savings_in' || t.kind === 'savings_out' ? 'savings' : t.payment_method,
    status: payload.mode === 'duplicate' ? 'done' : t.status,
    dateText: payload.mode === 'duplicate' ? today : formatDateBR(t.date),
    competence: payload.mode === 'edit' && t.competence_month !== t.date.slice(0, 7) ? t.competence_month : null,
    categoryId: t.category_id,
    isRefund: t.is_refund,
  };
}

type TransactionSheetProps = {
  open: boolean;
  payload: LaunchPayload;
  /** Muda a cada abertura: recria o formulário com os valores do payload. */
  formKey: number;
  onClose: () => void;
};

export function TransactionSheet({ open, payload, formKey, onClose }: TransactionSheetProps) {
  const title = payload.mode === 'edit' ? 'Editar lançamento' : 'Novo lançamento';
  return (
    <BottomSheet open={open} onClose={onClose} title={title} scrollable>
      <TransactionForm key={formKey} payload={payload} onDone={onClose} />
    </BottomSheet>
  );
}

function TransactionForm({ payload, onDone }: { payload: LaunchPayload; onDone: () => void }) {
  const { householdId, me, partner, couple } = useHousehold();
  const toast = useToast();
  const categories = useCategories();
  const save = useSaveTransaction();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const [descriptionFocused, setDescriptionFocused] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<LocalFile[]>([]);

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues(payload, me),
  });

  const direction = useWatch({ control, name: 'direction' });
  const whose = useWatch({ control, name: 'whose' });
  const method = useWatch({ control, name: 'method' });
  const mySharePct = useWatch({ control, name: 'mySharePct' });
  const description = useWatch({ control, name: 'description' });
  const dateText = useWatch({ control, name: 'dateText' });
  const dateMonth = parseDateBR(dateText)?.slice(0, 7) ?? null;
  const kind = kindOf(direction, method);
  const isSavings = method === 'savings';

  // Autocompletar: espera a digitação parar um pouco antes de consultar.
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(description), 250);
    return () => clearTimeout(timer);
  }, [description]);
  const suggestions = useDescriptionSuggestions(descriptionFocused ? query : '');
  const visibleSuggestions = (suggestions.data ?? []).filter(
    (s) => s.description.toLocaleLowerCase('pt-BR') !== description.trim().toLocaleLowerCase('pt-BR'),
  );

  const categoryKind = direction === 'out' ? 'expense' : 'income';
  const categoryOptions = useMemo(
    () => (categories.data ?? []).filter((c) => c.kind === categoryKind),
    [categories.data, categoryKind],
  );
  const categoryName = (id: string | null) => categories.data?.find((c) => c.id === id)?.name;

  const applySuggestion = (s: DescriptionSuggestion) => {
    const nextDirection: Direction = s.kind === 'income' || s.kind === 'savings_out' ? 'in' : 'out';
    setValue('description', s.description, { shouldValidate: true });
    setValue('direction', nextDirection);
    setValue('method', s.kind === 'savings_in' || s.kind === 'savings_out' ? 'savings' : s.payment_method);
    setValue('categoryId', s.category_id);
    setDescriptionFocused(false);
  };

  const changeDirection = (next: Direction) => {
    setValue('direction', next);
    // Categoria de saída não serve para entrada (e vice-versa).
    const current = categories.data?.find((c) => c.id === getValues('categoryId'));
    if (current && current.kind !== (next === 'out' ? 'expense' : 'income')) setValue('categoryId', null);
    if (next === 'out') setValue('isRefund', false);
  };

  const onSubmit = async (values: FormValues) => {
    if (!householdId || !me.id) return;
    setServerError(null);

    const date = parseDateBR(values.dateText)!;
    const payerId = values.payer === 'partner' && partner?.id ? partner.id : me.id;
    const ownerId = values.whose === 'me' ? me.id : values.whose === 'partner' && partner?.id ? partner.id : payerId;
    const shared = values.whose === 'couple';
    const txKind = kindOf(values.direction, values.method);
    const savings = txKind === 'savings_in' || txKind === 'savings_out';
    let transactionId: string;

    try {
      const row: TablesInsert<'transactions'> = {
        household_id: householdId,
        owner_id: ownerId,
        paid_by: shared ? payerId : ownerId,
        kind: txKind,
        description: values.description.trim(),
        amount_cents: values.amountCents,
        date,
        // Competência pode ser outro mês (ex.: salário que caiu em novembro e é de dezembro).
        competence_month: values.competence ?? date.slice(0, 7),
        payment_method: values.method,
        status: values.status,
        scope: shared ? 'shared' : 'personal',
        // owner_share_pct é a parte do dono (quem pagou), não necessariamente a minha.
        owner_share_pct: shared ? (payerId === me.id ? values.mySharePct : 100 - values.mySharePct) : null,
        category_id: savings ? null : values.categoryId,
        is_refund: txKind === 'income' && values.isRefund,
        savings_box_id: savings ? await fetchSavingsBoxId(ownerId) : null,
      };
      transactionId = await save.mutateAsync({
        id: payload.mode === 'edit' ? payload.transaction.id : undefined,
        values: row,
      });
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }

    // Lançamento salvo: agora os anexos. Falha aqui não desfaz o lançamento.
    let attachmentFailed = false;
    if (payload.mode === 'new' && payload.attachment) {
      await linkAttachment(payload.attachment.id, transactionId).catch(() => {
        attachmentFailed = true;
      });
    }
    for (const file of pendingFiles) {
      await uploadAttachment({ householdId, ownerId: me.id, file, kind: 'receipt', transactionId }).catch(() => {
        attachmentFailed = true;
      });
    }
    if ((payload.mode === 'new' && payload.attachment) || pendingFiles.length > 0) {
      void queryClient.invalidateQueries({ queryKey: attachmentKeys.all });
    }

    hapticConfirm();
    toast.show(
      attachmentFailed
        ? 'Lançado, mas o anexo não subiu. Anexe de novo pelo lançamento.'
        : payload.mode === 'edit'
          ? 'Alterado'
          : 'Lançado',
    );
    onDone();
  };

  const whoseOptions = [
    { value: 'me' as const, label: me.name, leading: <Avatar name={me.name} color={me.color} size={20} /> },
    ...(partner
      ? [
          {
            value: 'partner' as const,
            label: partner.name,
            leading: <Avatar name={partner.name} color={partner.color} size={20} />,
          },
        ]
      : []),
    {
      value: 'couple' as const,
      label: couple.name,
      leading: <Avatar name={couple.name} color={couple.color} size={20} />,
    },
  ];
  const methods: Method[] = method === 'cash' ? [...QUICK_METHODS, 'cash'] : QUICK_METHODS;

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="direction"
        render={({ field }) => (
          <Segmented<Direction>
            accessibilityLabel="Saída ou entrada"
            value={field.value}
            onChange={changeDirection}
            options={[
              { value: 'out', label: 'Saída' },
              { value: 'in', label: 'Entrada' },
            ]}
          />
        )}
      />

      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          De quem é
        </Text>
        <Controller
          control={control}
          name="whose"
          render={({ field }) => (
            <Segmented<Whose>
              accessibilityLabel="De quem é"
              value={field.value}
              onChange={field.onChange}
              options={whoseOptions}
            />
          )}
        />
      </View>

      {whose === 'couple' ? (
        <Card tone="sand" style={styles.group}>
          {partner ? (
            <View style={styles.group}>
              <Text variant="label" color="inkSoft">
                Quem pagou
              </Text>
              <Controller
                control={control}
                name="payer"
                render={({ field }) => (
                  <Segmented<Payer>
                    accessibilityLabel="Quem pagou"
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: 'me', label: me.name },
                      { value: 'partner', label: partner.name },
                    ]}
                  />
                )}
              />
            </View>
          ) : null}
          <Controller
            control={control}
            name="mySharePct"
            render={({ field }) => (
              <Field
                inSheet
                label={`Parte de ${me.name} (%)`}
                keyboardType="number-pad"
                maxLength={3}
                value={String(field.value)}
                onChangeText={(text) => {
                  const digits = text.replace(/\D/g, '');
                  field.onChange(digits === '' ? 0 : Number(digits));
                }}
                error={errors.mySharePct?.message}
              />
            )}
          />
          {mySharePct >= 0 && mySharePct <= 100 ? (
            <Text variant="caption" color="inkSoft">
              {`${partner?.name ?? 'A outra pessoa'} fica com ${100 - mySharePct}%.`}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <View style={styles.group}>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <Field
              inSheet
              label="Descrição"
              placeholder={direction === 'out' ? 'Ex.: Uber, Zaffari, farmácia' : 'Ex.: Salário, vale'}
              autoCapitalize="sentences"
              value={field.value}
              onChangeText={field.onChange}
              onFocus={() => setDescriptionFocused(true)}
              onBlur={() => {
                field.onBlur();
                // Dá tempo de o toque na sugestão chegar antes de esconder a lista.
                setTimeout(() => setDescriptionFocused(false), 150);
              }}
              error={errors.description?.message}
            />
          )}
        />
        {descriptionFocused && visibleSuggestions.length > 0 ? (
          <Card flush>
            {visibleSuggestions.map((s, index) => (
              <Row
                key={s.description}
                last={index === visibleSuggestions.length - 1}
                title={s.description}
                subtitle={[categoryName(s.category_id), PAYMENT_LABELS[s.payment_method]].filter(Boolean).join(' · ')}
                onPress={() => applySuggestion(s)}
                accessibilityLabel={`Usar ${s.description}`}
              />
            ))}
          </Card>
        ) : null}
      </View>

      <Controller
        control={control}
        name="amountCents"
        render={({ field }) => (
          <MoneyInput
            inSheet
            label="Valor"
            value={field.value}
            onChange={field.onChange}
            error={errors.amountCents?.message}
          />
        )}
      />

      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          Pagamento
        </Text>
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <View style={styles.chips}>
              {methods
                .filter((m) => !(direction === 'in' && m === 'credit'))
                .map((m) => (
                  <Chip
                    key={m}
                    label={PAYMENT_LABELS[m]}
                    selected={field.value === m}
                    onPress={() => field.onChange(m)}
                  />
                ))}
            </View>
          )}
        />
        {isSavings ? (
          <Text variant="caption" color="inkSoft">
            {direction === 'out'
              ? 'Vai para a caixinha. Sai do dinheiro do mês.'
              : 'Sai da caixinha e volta para o mês.'}
          </Text>
        ) : null}
      </View>

      {method === 'credit' ? (
        <EmptyState>
          Compra no crédito entra pela aba Cartão, em Compra no cartão, já com as parcelas e o responsável.
        </EmptyState>
      ) : null}

      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <Segmented<Enums<'transaction_status'>>
            accessibilityLabel="Realizado ou previsto"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: 'done', label: 'Realizado' },
              { value: 'planned', label: 'Previsto' },
            ]}
          />
        )}
      />

      <Controller
        control={control}
        name="dateText"
        render={({ field }) => {
          const today = formatDateBR(todaySaoPaulo());
          const yesterday = formatDateBR(addDays(todaySaoPaulo(), -1));
          return (
            <View style={styles.group}>
              <Field
                inSheet
                label="Data"
                placeholder="DD/MM/AAAA"
                keyboardType="number-pad"
                maxLength={10}
                value={field.value}
                onChangeText={(text) => field.onChange(maskDateInput(text))}
                onBlur={field.onBlur}
                error={errors.dateText?.message}
              />
              <View style={styles.chips}>
                <Chip label="Hoje" selected={field.value === today} onPress={() => field.onChange(today)} />
                <Chip label="Ontem" selected={field.value === yesterday} onPress={() => field.onChange(yesterday)} />
              </View>
            </View>
          );
        }}
      />

      {dateMonth ? (
        <Controller
          control={control}
          name="competence"
          render={({ field }) =>
            field.value === null ? (
              <View style={styles.competenceRow}>
                <Text variant="caption" color="inkSoft" style={styles.flex}>
                  {`Conta em ${monthNameLower(dateMonth)}.`}
                </Text>
                <Button variant="text" title="É de outro mês" onPress={() => field.onChange(addMonths(dateMonth, 1))} />
              </View>
            ) : (
              <View style={styles.group}>
                <Text variant="label" color="inkSoft">
                  Conta no mês
                </Text>
                <View style={styles.competenceRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Mês anterior"
                    hitSlop={12}
                    onPress={() => field.onChange(addMonths(field.value!, -1))}>
                    <CaretLeftIcon size={20} color={colors.ink} />
                  </Pressable>
                  <Text style={styles.competenceLabel}>{formatMonth(field.value)}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Próximo mês"
                    hitSlop={12}
                    onPress={() => field.onChange(addMonths(field.value!, 1))}>
                    <CaretRightIcon size={20} color={colors.ink} />
                  </Pressable>
                </View>
                <Text variant="caption" color="ochre">
                  {field.value === dateMonth
                    ? 'Mesmo mês da data.'
                    : `Entra nos totais de ${monthNameLower(field.value)}, não de ${monthNameLower(dateMonth)}.`}
                </Text>
                <Button variant="text" title="Usar o mês da data" onPress={() => field.onChange(null)} />
              </View>
            )
          }
        />
      ) : null}

      {!isSavings ? (
        <View style={styles.group}>
          <Text variant="label" color="inkSoft">
            Categoria
          </Text>
          <Controller
            control={control}
            name="categoryId"
            render={({ field }) => (
              <View style={styles.chips}>
                {categoryOptions.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={field.value === c.id}
                    onPress={() => field.onChange(field.value === c.id ? null : c.id)}
                  />
                ))}
              </View>
            )}
          />
        </View>
      ) : null}

      {kind === 'income' ? (
        <Controller
          control={control}
          name="isRefund"
          render={({ field }) => (
            <View style={styles.group}>
              <View style={styles.chips}>
                <Chip label="Reembolso de alguém" selected={field.value} onPress={() => field.onChange(!field.value)} />
              </View>
              <Text variant="caption" color="inkSoft">
                Reembolso (ex.: a parte da mãe na fatura) não conta como dinheiro do mês.
              </Text>
            </View>
          )}
        />
      ) : null}

      {payload.mode === 'edit' && householdId && me.id ? (
        <TransactionAttachments transactionId={payload.transaction.id} householdId={householdId} ownerId={me.id} />
      ) : (
        <>
          {payload.mode === 'new' && payload.attachment ? (
            <Card flush>
              <Row
                last
                leading={attachmentIcon(payload.attachment.mime_type)}
                title={payload.attachment.file_name ?? 'Documento'}
                subtitle="Fica ligado a este lançamento"
              />
            </Card>
          ) : null}
          <PendingAttachments
            files={pendingFiles}
            onAdd={(file) => setPendingFiles((list) => [...list, file])}
            onRemove={(index) => setPendingFiles((list) => list.filter((_, i) => i !== index))}
          />
        </>
      )}

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}

      <Button
        title={payload.mode === 'edit' ? 'Salvar alterações' : 'Salvar'}
        loading={isSubmitting}
        disabled={method === 'credit'}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5] },
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  flex: { flex: 1 },
  competenceRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  competenceLabel: { flex: 1, textAlign: 'center' },
});
