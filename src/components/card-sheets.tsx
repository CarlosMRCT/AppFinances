import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { Avatar, BottomSheet, Button, Chip, Field, MoneyInput, Segmented, Text, useToast } from '@/components/ui';
import {
  cardErrorMessage,
  useCreatePurchase,
  useSaveCard,
  type CreditCard,
  type Responsible,
} from '@/hooks/use-card';
import { useHousehold, useHouseholdProfiles, type Member } from '@/hooks/use-household';
import { useCategories } from '@/hooks/use-month-data';
import { previewBillMonth } from '@/lib/card';
import { hapticConfirm } from '@/lib/haptics';
import { formatBRL } from '@/lib/money';
import {
  addDays,
  addMonths,
  formatDateBR,
  formatMonthShort,
  maskDateInput,
  parseDateBR,
  todaySaoPaulo,
} from '@/lib/month';
import { space } from '@/theme';

const dayField = (message: string) =>
  z.string().refine((t) => /^\d{1,2}$/.test(t) && Number(t) >= 1 && Number(t) <= 31, message);

// ---------------------------------------------------------------------------
// Cadastro do cartão
// ---------------------------------------------------------------------------

const cardSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome ao cartão.').max(60, 'Máximo de 60 caracteres.'),
  closingText: dayField('Dia entre 1 e 31.'),
  dueText: dayField('Dia entre 1 e 31.'),
  owner: z.enum(['me', 'partner']),
  pixKey: z.string().trim().max(140, 'Máximo de 140 caracteres.'),
});
type CardFormValues = z.infer<typeof cardSchema>;

type CardSheetProps = {
  open: boolean;
  /** null = cartão novo. */
  card: CreditCard | null;
  formKey: number;
  onClose: () => void;
};

export function CardSettingsSheet({ open, card, formKey, onClose }: CardSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={card ? 'Ajustar cartão' : 'Cadastrar cartão'} scrollable>
      <CardForm key={formKey} card={card} onDone={onClose} />
    </BottomSheet>
  );
}

function CardForm({ card, onDone }: { card: CreditCard | null; onDone: () => void }) {
  const { householdId, me, partner } = useHousehold();
  const profiles = useHouseholdProfiles();
  const myPix = profiles.data?.find((p) => p.id === me.id)?.pix_key ?? '';
  const save = useSaveCard();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CardFormValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      name: card?.name ?? '',
      closingText: card ? String(card.closing_day) : '',
      dueText: card ? String(card.due_day) : '',
      owner: card && card.owner_id !== me.id ? 'partner' : 'me',
      pixKey: myPix,
    },
  });
  const owner = useWatch({ control, name: 'owner' });

  const onSubmit = async (values: CardFormValues) => {
    if (!householdId || !me.id) return;
    setServerError(null);
    const ownerId = values.owner === 'partner' && partner?.id ? partner.id : me.id;
    try {
      await save.mutateAsync({
        id: card?.id,
        householdId,
        values: {
          name: values.name,
          closingDay: Number(values.closingText),
          dueDay: Number(values.dueText),
          ownerId,
        },
        myPixKey: ownerId === me.id ? { userId: me.id, value: values.pixKey } : undefined,
      });
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show(card ? 'Cartão alterado' : 'Cartão cadastrado');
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
            label="Nome do cartão"
            placeholder="Ex.: Nubank"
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
            De quem é o cartão
          </Text>
          <Controller
            control={control}
            name="owner"
            render={({ field }) => (
              <Segmented<'me' | 'partner'>
                accessibilityLabel="De quem é o cartão"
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
      <View style={styles.row}>
        <View style={styles.flex}>
          <Controller
            control={control}
            name="closingText"
            render={({ field }) => (
              <Field
                inSheet
                label="Dia do fechamento"
                keyboardType="number-pad"
                maxLength={2}
                value={field.value}
                onChangeText={(text) => field.onChange(text.replace(/\D/g, ''))}
                error={errors.closingText?.message}
              />
            )}
          />
        </View>
        <View style={styles.flex}>
          <Controller
            control={control}
            name="dueText"
            render={({ field }) => (
              <Field
                inSheet
                label="Dia do vencimento"
                keyboardType="number-pad"
                maxLength={2}
                value={field.value}
                onChangeText={(text) => field.onChange(text.replace(/\D/g, ''))}
                error={errors.dueText?.message}
              />
            )}
          />
        </View>
      </View>
      <Text variant="caption" color="inkSoft">
        Compra no dia do fechamento ou depois entra na fatura do mês seguinte.
      </Text>
      {owner === 'me' ? (
        <Controller
          control={control}
          name="pixKey"
          render={({ field }) => (
            <Field
              inSheet
              label="Sua chave Pix (vai no texto da cobrança)"
              autoCapitalize="none"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.pixKey?.message}
            />
          )}
        />
      ) : null}
      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Salvar" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Compra no cartão
// ---------------------------------------------------------------------------

const purchaseSchema = z.object({
  description: z.string().trim().min(1, 'Informe o estabelecimento.').max(110, 'Máximo de 110 caracteres.'),
  installmentCents: z.number().int().positive('Informe o valor da parcela.'),
  installmentsText: z
    .string()
    .refine((t) => /^\d{1,2}$/.test(t) && Number(t) >= 1 && Number(t) <= 72, 'Entre 1 e 72 parcelas.'),
  responsible: z.enum(['owner', 'shared', 'third_party']),
  categoryId: z.string().nullable(),
  dateText: z.string().refine((t) => parseDateBR(t) !== null, 'Data inválida. Use DD/MM/AAAA.'),
});
type PurchaseFormValues = z.infer<typeof purchaseSchema>;

const QUICK_INSTALLMENTS = [1, 2, 3, 4, 6, 10, 12];

type PurchaseSheetProps = {
  open: boolean;
  card: CreditCard | null;
  /** Dono do cartão: a opção "<pessoa>" do responsável. */
  owner: Member;
  /** Nome do terceiro padrão (ex.: Mãe). */
  thirdPartyName: string;
  formKey: number;
  onClose: () => void;
};

export function PurchaseSheet({ open, card, owner, thirdPartyName, formKey, onClose }: PurchaseSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Compra no cartão" scrollable>
      {card ? (
        <PurchaseForm key={formKey} card={card} owner={owner} thirdPartyName={thirdPartyName} onDone={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function PurchaseForm({
  card,
  owner,
  thirdPartyName,
  onDone,
}: {
  card: CreditCard;
  owner: Member;
  thirdPartyName: string;
  onDone: () => void;
}) {
  const { couple } = useHousehold();
  const categories = useCategories();
  const create = useCreatePurchase();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const today = formatDateBR(todaySaoPaulo());
  const yesterday = formatDateBR(addDays(todaySaoPaulo(), -1));

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      description: '',
      installmentCents: 0,
      installmentsText: '1',
      responsible: 'owner',
      categoryId: null,
      dateText: today,
    },
  });

  const dateText = useWatch({ control, name: 'dateText' });
  const installmentsText = useWatch({ control, name: 'installmentsText' });
  const installmentCents = useWatch({ control, name: 'installmentCents' });

  const expenseCategories = useMemo(
    () => (categories.data ?? []).filter((c) => c.kind === 'expense'),
    [categories.data],
  );

  // Prévia de onde a compra cai; o banco recalcula ao salvar.
  const date = parseDateBR(dateText);
  const count = Number(installmentsText);
  const firstBill = date ? previewBillMonth(date, card.closing_day) : null;
  const preview =
    firstBill && count >= 1 && count <= 72
      ? [
          `Entra na fatura de ${formatMonthShort(firstBill)}`,
          count > 1 ? `última em ${formatMonthShort(addMonths(firstBill, count - 1))}` : null,
          installmentCents > 0 && count > 1 ? `${count}x de ${formatBRL(installmentCents)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : null;

  const onSubmit = async (values: PurchaseFormValues) => {
    setServerError(null);
    try {
      await create.mutateAsync({
        cardId: card.id,
        description: values.description,
        installmentCents: values.installmentCents,
        installments: Number(values.installmentsText),
        responsible: values.responsible,
        categoryId: values.categoryId,
        purchaseDate: parseDateBR(values.dateText)!,
      });
    } catch (error) {
      setServerError(cardErrorMessage(error));
      return;
    }
    hapticConfirm();
    toast.show('Compra lançada');
    onDone();
  };

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <Field
            inSheet
            label="Estabelecimento"
            placeholder="Ex.: Shein, Pisos do Bosque"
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
        name="installmentsText"
        render={({ field }) => (
          <View style={styles.group}>
            <Field
              inSheet
              label="Parcelas"
              keyboardType="number-pad"
              maxLength={2}
              value={field.value}
              onChangeText={(text) => field.onChange(text.replace(/\D/g, ''))}
              error={errors.installmentsText?.message}
            />
            <View style={styles.chips}>
              {QUICK_INSTALLMENTS.map((n) => (
                <Chip
                  key={n}
                  label={n === 1 ? 'À vista' : `${n}x`}
                  selected={field.value === String(n)}
                  onPress={() => field.onChange(String(n))}
                />
              ))}
            </View>
          </View>
        )}
      />

      <View style={styles.group}>
        <Text variant="label" color="inkSoft">
          Responsável
        </Text>
        <Controller
          control={control}
          name="responsible"
          render={({ field }) => (
            <Segmented<Responsible>
              accessibilityLabel="Responsável"
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'third_party', label: thirdPartyName },
                {
                  value: 'owner',
                  label: owner.name,
                  leading: <Avatar name={owner.name} color={owner.color} size={20} />,
                },
                {
                  value: 'shared',
                  label: couple.name,
                  leading: <Avatar name={couple.name} color={couple.color} size={20} />,
                },
              ]}
            />
          )}
        />
        <Text variant="caption" color="inkSoft">
          {`Casal divide meio a meio e entra no acerto. ${thirdPartyName} entra na cobrança dela.`}
        </Text>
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

      <Controller
        control={control}
        name="dateText"
        render={({ field }) => (
          <View style={styles.group}>
            <Field
              inSheet
              label="Data da compra"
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
        )}
      />

      {preview ? (
        <Text variant="caption" color="inkSoft">
          {`${preview}.`}
        </Text>
      ) : null}

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button title="Salvar compra" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5] },
  group: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
