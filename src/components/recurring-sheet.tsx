import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { Avatar, BottomSheet, Button, Chip, Field, MoneyInput, Segmented, Text, useToast } from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import { useCategories } from '@/hooks/use-month-data';
import { useDeleteRecurring, useSaveRecurring, type RecurringItem } from '@/hooks/use-recurring';
import { hapticConfirm } from '@/lib/haptics';
import { PAYMENT_LABELS } from '@/lib/labels';
import { usePeriod } from '@/providers/period-provider';
import { space } from '@/theme';
import type { Enums } from '@/types/database';

type Whose = 'me' | 'partner' | 'couple';
type Method = 'debit' | 'pix' | 'credit' | 'cash';

const METHODS: Method[] = ['debit', 'pix', 'credit', 'cash'];

const schema = z.object({
  description: z.string().trim().min(1, 'Descreva o fixo.').max(120, 'Máximo de 120 caracteres.'),
  amountCents: z.number().int().positive('Informe o valor.'),
  dayText: z.string().refine((t) => /^\d{1,2}$/.test(t) && Number(t) >= 1 && Number(t) <= 31, 'Dia entre 1 e 31.'),
  whose: z.enum(['me', 'partner', 'couple']),
  method: z.enum(['debit', 'pix', 'credit', 'cash']),
  categoryId: z.string().nullable(),
});
type FormValues = z.infer<typeof schema>;

type RecurringSheetProps = {
  open: boolean;
  /** null = novo fixo. */
  item: RecurringItem | null;
  /** Muda a cada abertura: recria o formulário com os valores do item. */
  formKey: number;
  onClose: () => void;
};

export function RecurringSheet({ open, item, formKey, onClose }: RecurringSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={item ? 'Editar fixo' : 'Novo fixo'} scrollable>
      <RecurringForm key={formKey} item={item} onDone={onClose} />
    </BottomSheet>
  );
}

function RecurringForm({ item, onDone }: { item: RecurringItem | null; onDone: () => void }) {
  const { householdId, me, partner, couple } = useHousehold();
  const { month } = usePeriod();
  const categories = useCategories();
  const save = useSaveRecurring();
  const remove = useDeleteRecurring();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          description: item.description,
          amountCents: item.amount_cents,
          dayText: String(item.day_of_month),
          whose: item.scope === 'shared' ? 'couple' : item.owner_id === me.id ? 'me' : 'partner',
          method: (METHODS as string[]).includes(item.payment_method) ? (item.payment_method as Method) : 'debit',
          categoryId: item.category_id,
        }
      : { description: '', amountCents: 0, dayText: '', whose: 'me', method: 'debit', categoryId: null },
  });

  const expenseCategories = useMemo(
    () => (categories.data ?? []).filter((c) => c.kind === 'expense'),
    [categories.data],
  );

  const persist = async (values: FormValues, isActive: boolean, message: string) => {
    if (!householdId || !me.id) return;
    setServerError(null);
    const ownerId = values.whose === 'partner' && partner?.id ? partner.id : me.id;
    try {
      await save.mutateAsync({
        id: item?.id,
        month,
        values: {
          household_id: householdId,
          owner_id: ownerId,
          description: values.description.trim(),
          amount_cents: values.amountCents,
          day_of_month: Number(values.dayText),
          payment_method: values.method as Enums<'payment_method'>,
          scope: values.whose === 'couple' ? 'shared' : 'personal',
          category_id: values.categoryId,
          is_active: isActive,
        },
      });
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show(message);
    onDone();
  };

  const onSubmit = (values: FormValues) => persist(values, item?.is_active ?? true, item ? 'Fixo alterado' : 'Fixo salvo');
  const toggleActive = (values: FormValues) =>
    persist(values, !item?.is_active, item?.is_active ? 'Fixo pausado' : 'Fixo retomado');

  const confirmDelete = () => {
    if (!item) return;
    Alert.alert(
      'Excluir fixo',
      `"${item.description}" sai da lista e os previstos dele a partir deste mês somem. O que já foi realizado fica.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () =>
            remove.mutate(item.id, {
              onSuccess: () => {
                toast.show('Fixo excluído');
                onDone();
              },
              onError: () => toast.show('Não foi possível excluir'),
            }),
        },
      ],
    );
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
    { value: 'couple' as const, label: couple.name, leading: <Avatar name={couple.name} color={couple.color} size={20} /> },
  ];

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <Field
            inSheet
            label="Descrição"
            placeholder="Ex.: Aluguel, internet, Netflix"
            autoCapitalize="sentences"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.description?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="amountCents"
        render={({ field }) => (
          <MoneyInput inSheet label="Valor" value={field.value} onChange={field.onChange} error={errors.amountCents?.message} />
        )}
      />

      <Controller
        control={control}
        name="dayText"
        render={({ field }) => (
          <Field
            inSheet
            label="Dia do mês"
            placeholder="Ex.: 10"
            keyboardType="number-pad"
            maxLength={2}
            value={field.value}
            onChangeText={(text) => field.onChange(text.replace(/\D/g, ''))}
            onBlur={field.onBlur}
            error={errors.dayText?.message}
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
            <Segmented<Whose> accessibilityLabel="De quem é" value={field.value} onChange={field.onChange} options={whoseOptions} />
          )}
        />
        <Text variant="caption" color="inkSoft">
          Fixo do Casal divide meio a meio.
        </Text>
      </View>

      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          Pagamento
        </Text>
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <View style={styles.chips}>
              {METHODS.map((m) => (
                <Chip key={m} label={PAYMENT_LABELS[m]} selected={field.value === m} onPress={() => field.onChange(m)} />
              ))}
            </View>
          )}
        />
      </View>

      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          Categoria
        </Text>
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => (
            <View style={styles.chips}>
              {expenseCategories.map((c) => (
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

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}

      <Button
        title={item ? 'Salvar alterações' : 'Salvar'}
        loading={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      />
      {item ? (
        <>
          <Text variant="caption" color="inkSoft">
            Mudanças valem para os previstos ainda não realizados, deste mês em diante.
          </Text>
          <Button
            variant="secondary"
            title={item.is_active ? 'Pausar' : 'Retomar'}
            disabled={isSubmitting}
            onPress={() => void handleSubmit(toggleActive)()}
          />
          <Button variant="text" title="Excluir fixo" loading={remove.isPending} onPress={confirmDelete} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5] },
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
