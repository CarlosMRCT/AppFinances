import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Money,
  MoneyInput,
  ProgressBar,
  Row,
  Segmented,
  Text,
  useToast,
} from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import {
  savingsErrorMessage,
  useDeleteSavingsBox,
  useSaveSavingsBox,
  useSavingsHistory,
  useSavingsMove,
  type SavingsBox,
} from '@/hooks/use-savings';
import { hapticConfirm } from '@/lib/haptics';
import { formatBRL } from '@/lib/money';
import {
  formatDateBR,
  formatMonth,
  maskDateInput,
  monthNameLower,
  parseDateBR,
  todaySaoPaulo,
  type MonthKey,
} from '@/lib/month';
import { formatPercent } from '@/lib/semaphore';
import { colors, space } from '@/theme';

// ---------------------------------------------------------------------------
// Progresso da meta (usado na lista e no histórico)
// ---------------------------------------------------------------------------

export function GoalProgress({ box }: { box: SavingsBox }) {
  if (box.goal_bp === null || box.goal_cents === null) {
    return (
      <Text variant="caption" color="inkSoft">
        Sem meta
      </Text>
    );
  }
  const reached = box.goal_bp >= 10000;
  return (
    <View style={styles.goal}>
      <ProgressBar
        valueBp={box.goal_bp}
        tone="forest"
        accessibilityLabel={`${box.name}: ${formatPercent(box.goal_bp)} da meta`}
      />
      <Text variant="caption" color={reached ? 'forest' : 'inkSoft'} style={styles.tabular}>
        {reached
          ? `Meta de ${formatBRL(box.goal_cents)} alcançada`
          : `${formatPercent(box.goal_bp)} de ${formatBRL(box.goal_cents)} · faltam ${formatBRL(box.goal_cents - Math.max(box.balance_cents, 0))}`}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Guardar / Resgatar
// ---------------------------------------------------------------------------

export type MoveRequest = {
  direction: 'in' | 'out';
  boxId: string | null;
  amountCents?: number;
  /** Mês em que conta. Nulo = mês da data. Ex.: guardar hoje o que sobrou de novembro. */
  competenceMonth?: MonthKey | null;
};

const moveSchema = z.object({
  boxId: z.string({ message: 'Escolha a caixinha.' }).min(1, 'Escolha a caixinha.'),
  amountCents: z.number().int().positive('Informe o valor.'),
  dateText: z.string().refine((t) => parseDateBR(t) !== null, 'Data inválida. Use DD/MM/AAAA.'),
});
type MoveValues = z.infer<typeof moveSchema>;

type MoveSheetProps = {
  request: MoveRequest | null;
  boxes: SavingsBox[];
  /** Muda a cada abertura: recria o formulário. */
  formKey: number;
  onClose: () => void;
};

export function SavingsMoveSheet({ request, boxes, formKey, onClose }: MoveSheetProps) {
  const title = request?.direction === 'out' ? 'Resgatar da caixinha' : 'Guardar na caixinha';
  return (
    <BottomSheet open={!!request} onClose={onClose} title={title} scrollable>
      {request ? <MoveForm key={formKey} request={request} boxes={boxes} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function MoveForm({ request, boxes, onDone }: { request: MoveRequest; boxes: SavingsBox[]; onDone: () => void }) {
  const { me, partner } = useHousehold();
  const move = useSavingsMove();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const isIn = request.direction === 'in';

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MoveValues>({
    resolver: zodResolver(moveSchema),
    defaultValues: {
      boxId: request.boxId ?? (boxes.length === 1 ? boxes[0].id : ''),
      amountCents: request.amountCents ?? 0,
      dateText: formatDateBR(todaySaoPaulo()),
    },
  });

  const boxId = useWatch({ control, name: 'boxId' });
  const dateText = useWatch({ control, name: 'dateText' });
  const box = boxes.find((b) => b.id === boxId);
  const date = parseDateBR(dateText);
  const competence = request.competenceMonth ?? null;
  const countsElsewhere = !!competence && !!date && date.slice(0, 7) !== competence;
  const ownerName = (id: string) => (id === me.id ? me.name : id === partner?.id ? partner.name : '');

  const onSubmit = async (values: MoveValues) => {
    setServerError(null);
    try {
      await move.mutateAsync({
        direction: request.direction,
        boxId: values.boxId,
        amountCents: values.amountCents,
        date: parseDateBR(values.dateText)!,
        competenceMonth: competence,
      });
    } catch (error) {
      setServerError(savingsErrorMessage(error));
      return;
    }
    hapticConfirm();
    toast.show(isIn ? 'Guardado' : 'Resgatado');
    onDone();
  };

  return (
    <View style={styles.form}>
      <Text color="inkSoft">
        {isIn
          ? 'Sai do dinheiro do mês e vai para a caixinha.'
          : 'Sai da caixinha e entra no mês como "Resgate".'}
      </Text>

      {boxes.length > 1 ? (
        <View style={styles.group}>
          <Text variant="label" color="inkSoft">
            Caixinha
          </Text>
          <Controller
            control={control}
            name="boxId"
            render={({ field }) => (
              <View style={styles.chips}>
                {boxes.map((b) => (
                  <Chip
                    key={b.id}
                    label={partner ? `${b.name} · ${ownerName(b.owner_id)}` : b.name}
                    selected={field.value === b.id}
                    onPress={() => field.onChange(b.id)}
                  />
                ))}
              </View>
            )}
          />
          {errors.boxId ? (
            <Text variant="caption" color="terracotta">
              {errors.boxId.message}
            </Text>
          ) : null}
        </View>
      ) : null}

      {box ? (
        <Text variant="caption" color="inkSoft" style={styles.tabular}>
          {`${box.name}${box.institution ? ` · ${box.institution}` : ''}: saldo de ${formatBRL(box.balance_cents)}`}
        </Text>
      ) : null}

      <Controller
        control={control}
        name="amountCents"
        render={({ field }) => (
          <MoneyInput
            inSheet
            label={isIn ? 'Quanto guardar' : 'Quanto resgatar'}
            value={field.value}
            onChange={field.onChange}
            error={errors.amountCents?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="dateText"
        render={({ field }) => (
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
        )}
      />
      {countsElsewhere && competence ? (
        <Text variant="caption" color="ochre">
          {`Conta em ${monthNameLower(competence)}, o mês de onde sobrou o dinheiro.`}
        </Text>
      ) : null}

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}

      <Button
        title={isIn ? 'Guardar' : 'Resgatar'}
        loading={isSubmitting}
        disabled={boxes.length === 0}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Nova caixinha / editar
// ---------------------------------------------------------------------------

const boxSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome à caixinha.').max(60, 'Máximo de 60 caracteres.'),
  institution: z.string().trim().max(60, 'Máximo de 60 caracteres.'),
  goalCents: z.number().int().min(0),
  owner: z.enum(['me', 'partner']),
});
type BoxValues = z.infer<typeof boxSchema>;

type BoxSheetProps = {
  open: boolean;
  box: SavingsBox | null;
  formKey: number;
  onClose: () => void;
};

export function SavingsBoxSheet({ open, box, formKey, onClose }: BoxSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={box ? 'Editar caixinha' : 'Nova caixinha'} scrollable>
      <BoxForm key={formKey} box={box} onDone={onClose} />
    </BottomSheet>
  );
}

function BoxForm({ box, onDone }: { box: SavingsBox | null; onDone: () => void }) {
  const { householdId, me, partner } = useHousehold();
  const save = useSaveSavingsBox();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BoxValues>({
    resolver: zodResolver(boxSchema),
    defaultValues: {
      name: box?.name ?? '',
      institution: box?.institution ?? '',
      goalCents: box?.goal_cents ?? 0,
      owner: box && partner && box.owner_id === partner.id ? 'partner' : 'me',
    },
  });

  const onSubmit = async (values: BoxValues) => {
    if (!householdId || !me.id) return;
    setServerError(null);
    const common = {
      name: values.name.trim(),
      institution: values.institution.trim() || null,
      // 0 = sem meta (o banco não aceita meta zero).
      goal_cents: values.goalCents > 0 ? values.goalCents : null,
    };
    try {
      if (box) {
        await save.mutateAsync({ mode: 'update', id: box.id, values: common });
      } else {
        const ownerId = values.owner === 'partner' && partner?.id ? partner.id : me.id;
        await save.mutateAsync({ mode: 'create', values: { ...common, household_id: householdId, owner_id: ownerId } });
      }
    } catch {
      setServerError('Não foi possível salvar. Confira a conexão e tente de novo.');
      return;
    }
    hapticConfirm();
    toast.show(box ? 'Alterada' : 'Caixinha criada');
    onDone();
  };

  return (
    <View style={styles.form}>
      {!box && partner ? (
        <View style={styles.group}>
          <Text variant="label" color="inkSoft">
            De quem é
          </Text>
          <Controller
            control={control}
            name="owner"
            render={({ field }) => (
              <Segmented<'me' | 'partner'>
                accessibilityLabel="De quem é a caixinha"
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
        name="name"
        render={({ field }) => (
          <Field
            inSheet
            label="Nome"
            placeholder="Ex.: Reserva, Viagem"
            autoCapitalize="sentences"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="institution"
        render={({ field }) => (
          <Field
            inSheet
            label="Onde está guardado"
            placeholder="Ex.: Nubank, Inter"
            autoCapitalize="words"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.institution?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="goalCents"
        render={({ field }) => (
          <View style={styles.group}>
            <MoneyInput inSheet label="Meta" value={field.value} onChange={field.onChange} />
            <Text variant="caption" color="inkSoft">
              Deixe em R$ 0,00 para não ter meta.
            </Text>
          </View>
        )}
      />

      {serverError ? <Text color="terracotta">{serverError}</Text> : null}
      <Button
        title={box ? 'Salvar alterações' : 'Criar caixinha'}
        loading={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Histórico de uma caixinha
// ---------------------------------------------------------------------------

type HistorySheetProps = {
  box: SavingsBox | null;
  onClose: () => void;
  onMove: (request: MoveRequest) => void;
  onEdit: (box: SavingsBox) => void;
};

export function SavingsHistorySheet({ box, onClose, onMove, onEdit }: HistorySheetProps) {
  return (
    <BottomSheet open={!!box} onClose={onClose} title={box?.name ?? ''} scrollable>
      {box ? <HistoryBody box={box} onClose={onClose} onMove={onMove} onEdit={onEdit} /> : null}
    </BottomSheet>
  );
}

function HistoryBody({
  box,
  onClose,
  onMove,
  onEdit,
}: {
  box: SavingsBox;
  onClose: () => void;
  onMove: (request: MoveRequest) => void;
  onEdit: (box: SavingsBox) => void;
}) {
  const history = useSavingsHistory(box.id);
  const remove = useDeleteSavingsBox();
  const toast = useToast();

  const confirmDelete = () => {
    if (box.balance_cents !== 0) {
      Alert.alert('Excluir caixinha', 'Resgate o saldo antes de excluir a caixinha.');
      return;
    }
    Alert.alert('Excluir caixinha', `Excluir "${box.name}"? O histórico continua nos lançamentos.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove.mutateAsync(box.id);
            onClose();
            toast.show('Excluída');
          } catch (error) {
            toast.show(savingsErrorMessage(error));
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.form}>
      <View style={styles.group}>
        {box.institution ? <Text color="inkSoft">{box.institution}</Text> : null}
        <Money cents={box.balance_cents} size="display" tone="neutral" style={styles.leftAligned} />
        <GoalProgress box={box} />
      </View>

      <View style={styles.actions}>
        <Button
          style={styles.flex}
          title="Guardar"
          onPress={() => {
            onClose();
            onMove({ direction: 'in', boxId: box.id });
          }}
        />
        <Button
          style={styles.flex}
          variant="secondary"
          title="Resgatar"
          disabled={box.balance_cents <= 0}
          onPress={() => {
            onClose();
            onMove({ direction: 'out', boxId: box.id });
          }}
        />
      </View>

      <View style={styles.group}>
        <Text variant="heading">Histórico</Text>
        {history.isPending ? (
          <ActivityIndicator color={colors.forest} />
        ) : history.isError ? (
          <EmptyState actionLabel="Tentar de novo" onAction={() => void history.refetch()}>
            Não deu para carregar o histórico.
          </EmptyState>
        ) : history.data.length === 0 ? (
          <EmptyState>Nada guardado ainda. Cada vez que guardar ou resgatar, aparece aqui.</EmptyState>
        ) : (
          <Card flush>
            {history.data.map((line, index) => {
              const otherMonth = line.date.slice(0, 7) !== line.competence_month;
              return (
                <Row
                  key={line.id}
                  last={index === history.data.length - 1}
                  title={line.kind === 'savings_in' ? 'Guardado' : 'Resgate'}
                  subtitle={[
                    formatDateBR(line.date),
                    otherMonth ? `conta em ${formatMonth(line.competence_month).toLocaleLowerCase('pt-BR')}` : null,
                    line.status === 'planned' ? 'previsto' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  trailing={
                    <Money
                      cents={line.signed_cents}
                      tone={line.status === 'planned' ? 'expected' : 'auto'}
                      showPlus
                    />
                  }
                />
              );
            })}
          </Card>
        )}
      </View>

      <View style={styles.inlineActions}>
        <Button
          variant="text"
          title="Editar"
          onPress={() => {
            onClose();
            onEdit(box);
          }}
        />
        <Button variant="text" title="Excluir" onPress={confirmDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5] },
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  goal: { gap: space[1] },
  tabular: { fontVariant: ['tabular-nums'] },
  leftAligned: { textAlign: 'left' },
  actions: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  inlineActions: { flexDirection: 'row', gap: space[6] },
});
