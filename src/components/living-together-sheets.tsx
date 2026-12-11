import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Chip, Field, MoneyInput, Text, useToast } from '@/components/ui';
import { useHousehold } from '@/hooks/use-household';
import type { Category } from '@/hooks/use-month-data';
import { savingsErrorMessage, useSaveSavingsBox, type SavingsBox } from '@/hooks/use-savings';
import { hapticConfirm } from '@/lib/haptics';
import { BASELINE_KEYS, BASELINE_LABELS, type BaselineKey } from '@/lib/living-together';
import { formatBRL } from '@/lib/money';
import { space } from '@/theme';

// ---------------------------------------------------------------------------
// Ajustar o "hoje" de Mercado, Comida fora ou Casa
// ---------------------------------------------------------------------------

type OverrideSheetProps = {
  target: { key: BaselineKey; averageCents: number; overrideCents: number | null } | null;
  /** Muda a cada abertura: recria o formulário. */
  formKey: number;
  onSave: (key: BaselineKey, cents: number | null) => void;
  onClose: () => void;
};

export function OverrideSheet({ target, formKey, onSave, onClose }: OverrideSheetProps) {
  return (
    <BottomSheet open={!!target} onClose={onClose} title={target ? BASELINE_LABELS[target.key] : ''}>
      {target ? <OverrideForm key={formKey} target={target} onSave={onSave} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function OverrideForm({
  target,
  onSave,
  onClose,
}: Required<Pick<OverrideSheetProps, 'onSave' | 'onClose'>> & { target: NonNullable<OverrideSheetProps['target']> }) {
  const [cents, setCents] = useState(target.overrideCents ?? target.averageCents);

  return (
    <>
      <Text color="inkSoft">
        {`A média real dos últimos 3 meses é ${formatBRL(target.averageCents)}. Digite outro valor se o mês de vocês for diferente.`}
      </Text>
      <MoneyInput label="Quanto você gasta hoje por mês" value={cents} onChange={setCents} inSheet autoFocus />
      <Button
        title="Usar este valor"
        onPress={() => {
          onSave(target.key, cents);
          onClose();
        }}
      />
      {target.overrideCents !== null ? (
        <Button
          variant="secondary"
          title="Voltar para a média real"
          onPress={() => {
            onSave(target.key, null);
            onClose();
          }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Categorias que entram na média
// ---------------------------------------------------------------------------

type CategoriesSheetProps = {
  open: boolean;
  formKey: number;
  categories: Category[];
  selected: Record<BaselineKey, string[]>;
  onSave: (selected: Record<BaselineKey, string[]>) => void;
  onClose: () => void;
};

export function CategoriesSheet({ open, formKey, categories, selected, onSave, onClose }: CategoriesSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Categorias da média" scrollable>
      {open ? (
        <CategoriesForm key={formKey} categories={categories} initial={selected} onSave={onSave} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function CategoriesForm({
  categories,
  initial,
  onSave,
  onClose,
}: {
  categories: Category[];
  initial: Record<BaselineKey, string[]>;
  onSave: (selected: Record<BaselineKey, string[]>) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(initial);
  const expense = categories.filter((c) => c.kind === 'expense');

  const toggle = (key: BaselineKey, id: string) =>
    setSelected((current) => ({
      ...current,
      [key]: current[key].includes(id) ? current[key].filter((x) => x !== id) : [...current[key], id],
    }));

  return (
    <>
      <Text color="inkSoft">Escolha de quais categorias sai a média real de cada linha.</Text>
      {BASELINE_KEYS.map((key) => (
        <View key={key} style={styles.group}>
          <Text variant="heading">{BASELINE_LABELS[key]}</Text>
          <View style={styles.chips}>
            {expense.map((c) => (
              <Chip key={c.id} label={c.name} selected={selected[key].includes(c.id)} onPress={() => toggle(key, c.id)} />
            ))}
          </View>
        </View>
      ))}
      <Button
        title="Salvar categorias"
        onPress={() => {
          onSave(selected);
          onClose();
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Criar a caixinha com a meta
// ---------------------------------------------------------------------------

export const GOAL_BOX_NAME = 'Morar juntos';
const DEFAULT_MONTHS = 6;

type GoalSheetProps = {
  open: boolean;
  formKey: number;
  monthlyCents: number;
  /** Caixinha "Morar juntos" que já existe: o botão atualiza a meta em vez de criar outra. */
  existing: SavingsBox | null;
  onClose: () => void;
};

export function GoalSheet({ open, formKey, monthlyCents, existing, onClose }: GoalSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={existing ? 'Atualizar meta' : 'Criar caixinha'}>
      {open ? <GoalForm key={formKey} monthlyCents={monthlyCents} existing={existing} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function GoalForm({
  monthlyCents,
  existing,
  onDone,
}: {
  monthlyCents: number;
  existing: SavingsBox | null;
  onDone: () => void;
}) {
  const { householdId, me } = useHousehold();
  const saveBox = useSaveSavingsBox();
  const toast = useToast();
  const [monthsText, setMonthsText] = useState(String(DEFAULT_MONTHS));
  const [error, setError] = useState<string | null>(null);

  const months = /^\d{1,2}$/.test(monthsText) ? Number(monthsText) : 0;
  const valid = months >= 1 && months <= 60;
  const goalCents = valid ? monthlyCents * months : 0;

  const submit = async () => {
    if (!valid || !householdId || !me.id) return;
    setError(null);
    try {
      await saveBox.mutateAsync(
        existing
          ? { mode: 'update', id: existing.id, values: { goal_cents: goalCents } }
          : {
              mode: 'create',
              values: { household_id: householdId, owner_id: me.id, name: GOAL_BOX_NAME, goal_cents: goalCents },
            },
      );
      hapticConfirm();
      toast.show(existing ? 'Meta atualizada' : 'Caixinha criada');
      onDone();
    } catch (e) {
      setError(savingsErrorMessage(e));
    }
  };

  return (
    <>
      <Text color="inkSoft">
        {`Guardando ${formatBRL(monthlyCents)} por mês, vocês já vivem com o custo novo e chegam na mudança com a diferença guardada.`}
      </Text>
      <Field
        inSheet
        label="Meses até a mudança"
        keyboardType="number-pad"
        value={monthsText}
        onChangeText={(t) => setMonthsText(t.replace(/\D/g, '').slice(0, 2))}
        error={monthsText !== '' && !valid ? 'Entre 1 e 60 meses.' : undefined}
      />
      <View style={styles.goalLine}>
        <Text variant="label" color="inkSoft">
          Meta da caixinha
        </Text>
        <Text variant="money">{valid ? formatBRL(goalCents) : formatBRL(0)}</Text>
      </View>
      {existing ? (
        <Text variant="caption" color="inkSoft">
          {`A caixinha ${existing.name} já existe. A meta dela vai ser trocada.`}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" color="terracotta">
          {error}
        </Text>
      ) : null}
      <Button
        title={existing ? 'Atualizar meta' : 'Criar caixinha'}
        loading={saveBox.isPending}
        disabled={!valid}
        onPress={submit}
      />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  goalLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
