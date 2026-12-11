import { zodResolver } from '@hookform/resolvers/zod';
import { CaretLeftIcon, CaretRightIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { Avatar, BottomSheet, Button, Field, MoneyInput, Segmented, Text, useToast } from '@/components/ui';
import { useDeleteDebt, useSaveDebt, useSetDebtPaid, type DebtLine } from '@/hooks/use-debts';
import { useHousehold } from '@/hooks/use-household';
import { hapticConfirm } from '@/lib/haptics';
import { formatBRL } from '@/lib/money';
import { addMonths, currentMonth, formatMonth, formatMonthShort, monthNameLower } from '@/lib/month';
import { colors, space } from '@/theme';

const schema = z.object({
  name: z.string().trim().min(1, 'Dê um nome.').max(80, 'Máximo de 80 caracteres.'),
  whose: z.enum(['me', 'partner']),
  installmentCents: z.number().int().positive('Informe o valor da parcela.'),
  installments: z.number().int().min(1, 'Pelo menos 1 parcela.').max(600, 'No máximo 600 parcelas.'),
  firstMonth: z.string(),
});
type FormValues = z.infer<typeof schema>;

/** "2026-05" -> "maio/2026" */
export function monthSlash(month: string): string {
  return `${monthNameLower(month)}/${month.slice(0, 4)}`;
}

/** Nova dívida ou edição. O total é parcela x parcelas, calculado. */
export function DebtFormSheet({
  open,
  debt,
  formKey,
  onClose,
}: {
  open: boolean;
  debt: DebtLine | null;
  formKey: number;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={debt ? 'Editar dívida' : 'Nova dívida'} scrollable>
      <DebtForm key={formKey} debt={debt} onDone={onClose} />
    </BottomSheet>
  );
}

function DebtForm({ debt, onDone }: { debt: DebtLine | null; onDone: () => void }) {
  const { householdId, me, partner } = useHousehold();
  const save = useSaveDebt();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: debt?.name ?? '',
      whose: debt && partner && debt.owner_id === partner.id ? 'partner' : 'me',
      installmentCents: debt?.installment_cents ?? 0,
      installments: debt?.installments ?? 12,
      firstMonth: debt?.first_month ?? currentMonth(),
    },
  });

  const installmentCents = useWatch({ control, name: 'installmentCents' });
  const installments = useWatch({ control, name: 'installments' });
  const firstMonth = useWatch({ control, name: 'firstMonth' });

  const onSubmit = async (values: FormValues) => {
    if (!householdId || !me.id) return;
    setServerError(null);
    try {
      await save.mutateAsync({
        id: debt?.id,
        values: {
          household_id: householdId,
          owner_id: values.whose === 'partner' && partner?.id ? partner.id : me.id,
          name: values.name.trim(),
          installment_cents: values.installmentCents,
          installments: values.installments,
          first_month: values.firstMonth,
        },
      });
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show(debt ? 'Alterada' : 'Dívida anotada');
    onDone();
  };

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <Field
            inSheet
            label="Nome"
            placeholder="Ex.: Empréstimo pessoal"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message}
          />
        )}
      />

      {partner ? (
        <View style={styles.group}>
          <Text variant="label" color="inkSoft">
            De quem é
          </Text>
          <Controller
            control={control}
            name="whose"
            render={({ field }) => (
              <Segmented<'me' | 'partner'>
                accessibilityLabel="De quem é a dívida"
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: 'me', label: me.name, leading: <Avatar name={me.name} color={me.color} size={20} /> },
                  {
                    value: 'partner',
                    label: partner.name,
                    leading: <Avatar name={partner.name} color={partner.color} size={20} />,
                  },
                ]}
              />
            )}
          />
        </View>
      ) : null}

      <Controller
        control={control}
        name="installmentCents"
        render={({ field }) => (
          <MoneyInput
            inSheet
            label="Valor da parcela"
            value={field.value}
            onChange={field.onChange}
            error={errors.installmentCents?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="installments"
        render={({ field }) => (
          <Field
            inSheet
            label="Número de parcelas"
            keyboardType="number-pad"
            maxLength={3}
            value={field.value ? String(field.value) : ''}
            onChangeText={(text) => {
              const digits = text.replace(/\D/g, '');
              field.onChange(digits === '' ? 0 : Number(digits));
            }}
            error={errors.installments?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="firstMonth"
        render={({ field }) => (
          <View style={styles.group}>
            <Text variant="label" color="inkSoft">
              Primeira parcela
            </Text>
            <View style={styles.monthRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mês anterior"
                hitSlop={12}
                onPress={() => field.onChange(addMonths(field.value, -1))}>
                <CaretLeftIcon size={20} color={colors.ink} />
              </Pressable>
              <Text style={styles.monthLabel}>{formatMonth(field.value)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Próximo mês"
                hitSlop={12}
                onPress={() => field.onChange(addMonths(field.value, 1))}>
                <CaretRightIcon size={20} color={colors.ink} />
              </Pressable>
            </View>
          </View>
        )}
      />

      {installmentCents > 0 && installments >= 1 ? (
        <Text variant="caption" color="inkSoft">
          {`Total de ${formatBRL(installmentCents * installments)}. Última parcela em ${formatMonthShort(
            addMonths(firstMonth, installments - 1),
          )}.`}
        </Text>
      ) : null}

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button
        title={debt ? 'Salvar alterações' : 'Salvar'}
        loading={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </View>
  );
}

/** Ações de uma dívida: quitar (ou reabrir), editar, excluir. */
export function DebtActionsSheet({
  debt,
  onClose,
  onEdit,
}: {
  debt: DebtLine | null;
  onClose: () => void;
  onEdit: (debt: DebtLine) => void;
}) {
  const setPaid = useSetDebtPaid();
  const remove = useDeleteDebt();
  const toast = useToast();

  const togglePaid = async (d: DebtLine) => {
    try {
      await setPaid.mutateAsync({ id: d.id, paid: d.status === 'active' });
    } catch {
      toast.show('Não foi possível salvar');
      return;
    }
    hapticConfirm();
    toast.show(d.status === 'active' ? 'Quitada' : 'Voltou para ativa');
    onClose();
  };

  const confirmDelete = (d: DebtLine) =>
    Alert.alert('Excluir dívida', `Excluir "${d.name}"? Ela sai da linha do tempo.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove.mutateAsync(d.id);
            onClose();
            toast.show('Excluída');
          } catch {
            toast.show('Não foi possível excluir');
          }
        },
      },
    ]);

  return (
    <BottomSheet open={!!debt} onClose={onClose} title={debt?.name ?? ''}>
      {debt ? (
        <View style={styles.form}>
          <Text color="inkSoft">
            {debt.status === 'paid'
              ? `Quitada em ${debt.paid_month ? monthSlash(debt.paid_month) : '?'}.`
              : `Parcela ${debt.paid_count} de ${debt.installments} · ${formatBRL(debt.installment_cents)} por mês · faltam ${formatBRL(debt.remaining_cents)}.`}
          </Text>
          <Button
            title={debt.status === 'active' ? 'Marcar como quitada' : 'Voltar para ativa'}
            loading={setPaid.isPending}
            onPress={() => void togglePaid(debt)}
          />
          <View style={styles.inline}>
            <Button
              variant="text"
              title="Editar"
              onPress={() => {
                onClose();
                onEdit(debt);
              }}
            />
            <Button variant="text" title="Excluir" onPress={() => confirmDelete(debt)} />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[4] },
  group: { gap: space[2] },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  monthLabel: { flex: 1, textAlign: 'center' },
  inline: { flexDirection: 'row', gap: space[6] },
});
